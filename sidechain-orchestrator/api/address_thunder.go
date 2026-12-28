package api

import (
	"context"
	"encoding/json"

	"connectrpc.com/connect/v2"

	pb "github.com/LayerTwo-Labs/sidesail/sidechain-orchestrator/gen/orchestrator/v1"
	"github.com/LayerTwo-Labs/sidesail/sidechain-orchestrator/rpc"
	"github.com/LayerTwo-Labs/sidesail/sidechain-orchestrator/sidechain/thunder"
)

// maxThunderTxBytes is the largest Thunder transaction JSON a call takes.
const maxThunderTxBytes = 1 << 20

// ThunderNode is the Thunder node RPC that AddressHandler forwards to.
type ThunderNode interface {
	CallRaw(ctx context.Context, method string, params any) (json.RawMessage, error)
}

// SetThunder sets the Thunder node for the Thunder calls. Call it before the handler serves.
func (h *AddressHandler) SetThunder(node ThunderNode) {
	h.thunder = node
}

func (h *AddressHandler) thunderCall(ctx context.Context, method string, params any) (json.RawMessage, error) {
	if h.thunder == nil {
		return nil, connect.NewError(connect.CodeUnavailable, "thunder is not configured")
	}
	raw, err := h.thunder.CallRaw(ctx, method, params)
	if err == nil {
		return raw, nil
	}
	if _, rejected := rpc.ErrorCode(err); rejected {
		return nil, connect.Errorf(connect.CodeUnknown, "thunder %s: %v", method, err).WithCause(err)
	}
	return nil, connect.Errorf(connect.CodeUnavailable, "thunder %s: %v", method, err).WithCause(err)
}

func (h *AddressHandler) ListThunderUtxos(ctx context.Context, req *pb.ListThunderUtxosRequest) (*pb.ListThunderUtxosResponse, error) {
	addresses := req.GetAddresses()
	if len(addresses) == 0 {
		return nil, connect.NewError(connect.CodeInvalidArgument, "no addresses")
	}
	if len(addresses) > maxAddressesPerCall {
		return nil, connect.Errorf(connect.CodeInvalidArgument, "%d addresses, the limit is %d", len(addresses), maxAddressesPerCall)
	}
	unique := make([]string, 0, len(addresses))
	seen := make(map[string]bool, len(addresses))
	for _, address := range addresses {
		if address == "" {
			return nil, connect.NewError(connect.CodeInvalidArgument, "empty address")
		}
		if !seen[address] {
			seen[address] = true
			unique = append(unique, address)
		}
	}

	raw, err := h.thunderCall(ctx, "get_utxos", []any{unique})
	if err != nil {
		return nil, err
	}
	utxos, err := thunder.ParseUtxos(raw)
	if err != nil {
		return nil, connect.Errorf(connect.CodeInternal, "%v", err).WithCause(err)
	}
	out := &pb.ListThunderUtxosResponse{Utxos: make([]*pb.ThunderUtxo, len(utxos))}
	for i, u := range utxos {
		out.Utxos[i] = &pb.ThunderUtxo{
			Json:         string(u.JSON),
			OutpointKind: u.Kind,
			Txid:         u.Txid,
			Vout:         u.Vout,
			ValueSats:    uint64(u.ValueSats),
			Address:      u.Address,
		}
	}
	return out, nil
}

func (h *AddressHandler) SubmitThunderTransaction(ctx context.Context, req *pb.SubmitThunderTransactionRequest) (*pb.SubmitThunderTransactionResponse, error) {
	tx := req.GetTransactionJson()
	if len(tx) > maxThunderTxBytes {
		return nil, connect.Errorf(connect.CodeInvalidArgument, "transaction is larger than %d bytes", maxThunderTxBytes)
	}
	var obj map[string]json.RawMessage
	if err := json.Unmarshal([]byte(tx), &obj); err != nil {
		return nil, connect.Errorf(connect.CodeInvalidArgument, "transaction is not a JSON object: %v", err)
	}

	raw, err := h.thunderCall(ctx, "submit_transaction", []any{json.RawMessage(tx)})
	if err != nil {
		return nil, err
	}
	var txid string
	if err := json.Unmarshal(raw, &txid); err != nil {
		return nil, connect.Errorf(connect.CodeInternal, "decode thunder txid %s: %v", raw, err).WithCause(err)
	}
	return &pb.SubmitThunderTransactionResponse{Txid: txid}, nil
}
