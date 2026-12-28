import {
  buildAndSignTransfer,
  buildAndSignWithdrawal,
  deriveKeys,
  loadThunderWasm,
  parseAddress,
  type ThunderInput,
  type ThunderSignedTransaction,
  type ThunderUtxo,
} from '@/lib/thunder-wasm';
import { sideFeeSats } from '@/lib/sidechains';
import type { ThunderSource } from '@/lib/wallet/source';
import { InsufficientFunds, type SendPreview, type WalletBalance, type WalletTx } from '@/lib/wallet/types';

/** The first key index of the Thunder node wallet. */
export const firstThunderIndex = 1;

export const thunderGapLimit = 20;

/** A Thunder coin with the key index of its address. */
export type ThunderCoin = { utxo: ThunderUtxo; keyIndex: number; txid: string; valueSats: bigint };

export type ThunderScan = { coins: ThunderCoin[]; nextIndex: number };

/** The Thunder keys of a BIP39 seed, signed in the browser through the Thunder signer. */
export class ThunderAccount {
  private readonly addresses = new Map<number, string>();
  private readonly indexes = new Map<string, number>();

  constructor(private readonly seed: Uint8Array) {}

  address(index: number): string {
    const known = this.addresses.get(index);
    if (known) {
      return known;
    }
    const { address } = deriveKeys(this.seed, index);
    this.addresses.set(index, address);
    this.indexes.set(address, index);
    return address;
  }

  indexOf(address: string): number | undefined {
    return this.indexes.get(address);
  }

  transfer(inputs: ThunderInput[], to: string, amountSats: bigint, changeAddress: string): ThunderSignedTransaction {
    return buildAndSignTransfer(this.seed, {
      inputs,
      recipients: [{ address: to, valueSats: amountSats }],
      feeSats: sideFeeSats,
      changeAddress,
    });
  }

  withdraw(
    inputs: ThunderInput[],
    request: { mainchainAddress: string; amountSats: bigint; feeSats: bigint; mainchainFeeSats: bigint },
    changeAddress: string,
  ): ThunderSignedTransaction {
    return buildAndSignWithdrawal(this.seed, { inputs, ...request, changeAddress });
  }

  wipe(): void {
    this.seed.fill(0);
    this.addresses.clear();
    this.indexes.clear();
  }
}

/** The Thunder half of the browser wallet. Its chain data comes from the AddressService Thunder calls. */
export class ThunderChain {
  private scanning: Promise<ThunderScan> | null = null;

  constructor(
    private readonly account: () => ThunderAccount,
    private readonly source: ThunderSource,
  ) {}

  /** Scans from index 1 until thunderGapLimit addresses in a row hold no coin. */
  scan(): Promise<ThunderScan> {
    if (!this.scanning) {
      this.scanning = this.runScan().finally(() => {
        this.scanning = null;
      });
    }
    return this.scanning;
  }

  private async runScan(): Promise<ThunderScan> {
    await loadThunderWasm();
    const account = this.account();
    const coins: ThunderCoin[] = [];
    let nextIndex = firstThunderIndex;
    for (let start = firstThunderIndex; start - nextIndex < thunderGapLimit; start += thunderGapLimit) {
      const batch = Array.from({ length: thunderGapLimit }, (_, i) => account.address(start + i));
      for (const u of await this.source.listThunderUtxos(batch)) {
        const keyIndex = account.indexOf(u.address);
        if (keyIndex === undefined) {
          throw new Error(`the server gave a Thunder coin at ${u.address}, which is not a wallet address`);
        }
        nextIndex = Math.max(nextIndex, keyIndex + 1);
        const utxo = JSON.parse(u.json) as ThunderUtxo;
        if ('Value' in utxo.output.content) {
          coins.push({ utxo, keyIndex, txid: u.txid, valueSats: u.valueSats });
        }
      }
    }
    return { coins, nextIndex };
  }

  async balance(): Promise<WalletBalance> {
    const { coins } = await this.scan();
    return { confirmedSats: coins.reduce((sum, c) => sum + c.valueSats, 0n), pendingSats: 0n };
  }

  /** One row per transaction that made a coin the wallet holds now. */
  async transactions(): Promise<WalletTx[]> {
    const { coins } = await this.scan();
    const byTxid = new Map<string, bigint>();
    for (const coin of coins) {
      byTxid.set(coin.txid, (byTxid.get(coin.txid) ?? 0n) + coin.valueSats);
    }
    return [...byTxid].map(([txid, amountSats]) => ({ txid, chain: 'thunder', amountSats }));
  }

  async receiveAddress(): Promise<string> {
    const { nextIndex } = await this.scan();
    return this.account().address(nextIndex);
  }

  async previewSend(amountSats: bigint): Promise<SendPreview> {
    const { change } = this.select((await this.scan()).coins, amountSats + sideFeeSats);
    return { feeSats: sideFeeSats, totalSats: amountSats + sideFeeSats, changeSats: change };
  }

  async send(to: string, amountSats: bigint): Promise<string> {
    if (amountSats <= 0n) {
      throw new Error('the amount must be positive');
    }
    const address = parseAddress(to.trim());
    const { coins, nextIndex } = await this.scan();
    const { inputs } = this.select(coins, amountSats + sideFeeSats);
    const account = this.account();
    return this.submit(account.transfer(inputs, address, amountSats, account.address(nextIndex)));
  }

  async withdraw(l1Address: string, amountSats: bigint, feeSats: bigint, mainchainFeeSats: bigint): Promise<string> {
    if (amountSats <= 0n) {
      throw new Error('the amount must be positive');
    }
    const { coins, nextIndex } = await this.scan();
    const { inputs } = this.select(coins, amountSats + feeSats + mainchainFeeSats);
    const account = this.account();
    const signed = account.withdraw(
      inputs,
      { mainchainAddress: l1Address.trim(), amountSats, feeSats, mainchainFeeSats },
      account.address(nextIndex),
    );
    return this.submit(signed);
  }

  private select(coins: ThunderCoin[], neededSats: bigint): { inputs: ThunderInput[]; change: bigint } {
    const sorted = [...coins].sort((a, b) => (a.valueSats === b.valueSats ? 0 : a.valueSats < b.valueSats ? 1 : -1));
    const inputs: ThunderInput[] = [];
    let total = 0n;
    for (const coin of sorted) {
      inputs.push({ utxo: coin.utxo, keyIndex: coin.keyIndex });
      total += coin.valueSats;
      if (total >= neededSats) {
        return { inputs, change: total - neededSats };
      }
    }
    throw new InsufficientFunds(neededSats, total);
  }

  private async submit(signed: ThunderSignedTransaction): Promise<string> {
    const txid = await this.source.submitThunderTransaction(JSON.stringify(signed.transaction));
    if (txid !== signed.txid) {
      throw new Error(`the Thunder node took ${txid}, the wallet signed ${signed.txid}`);
    }
    return txid;
  }
}
