package api

import (
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strconv"
	"strings"
	"testing"

	"connectrpc.com/connect/v2"
	"github.com/stretchr/testify/require"

	pb "github.com/LayerTwo-Labs/sidesail/sidechain-orchestrator/gen/orchestrator/v1"
	"github.com/LayerTwo-Labs/sidesail/sidechain-orchestrator/sidechain"
)

type thunderCall struct {
	Method string            `json:"method"`
	Params []json.RawMessage `json:"params"`
}

// fakeThunder is a Thunder JSON-RPC server that answers each method with a fixed body.
func fakeThunder(t *testing.T, answers map[string]string) (*sidechain.JSONRPCProxy, *[]thunderCall) {
	t.Helper()
	var calls []thunderCall
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		body, err := io.ReadAll(r.Body)
		if err != nil {
			t.Error(err)
			return
		}
		var call thunderCall
		if err := json.Unmarshal(body, &call); err != nil {
			t.Error(err)
			return
		}
		calls = append(calls, call)
		answer, ok := answers[call.Method]
		if !ok {
			answer = `"error":{"code":-32601,"message":"Method not found"}`
		}
		_, _ = io.WriteString(w, `{"jsonrpc":"2.0","id":1,`+answer+`}`)
	}))
	t.Cleanup(server.Close)
	host, portText, err := net.SplitHostPort(server.Listener.Addr().String())
	require.NoError(t, err)
	port, err := strconv.Atoi(portText)
	require.NoError(t, err)
	return sidechain.NewJSONRPCProxy(host, port), &calls
}

const thunderUtxosJSON = `[` +
	`{"outpoint":{"Regular":{"txid":"aa","vout":1}},"output":{"address":"addr1","content":{"Value":5000}}},` +
	`{"outpoint":{"Deposit":"bb:2"},"output":{"address":"addr2","content":{"Value":700}}},` +
	`{"outpoint":{"Coinbase":{"txid":"cc","vout":0}},"output":{"address":"addr1","content":{"Withdrawal":{"value":9,"main_fee":1,"main_address":"x"}}}}` +
	`]`

func TestAddressHandlerListThunderUtxos(t *testing.T) {
	proxy, calls := fakeThunder(t, map[string]string{"get_utxos": `"result":` + thunderUtxosJSON})
	h := NewAddressHandler(&fakeAddressChain{})
	h.SetThunder(proxy)

	resp, err := h.ListThunderUtxos(t.Context(), &pb.ListThunderUtxosRequest{Addresses: []string{"addr1", "addr2", "addr1"}})
	require.NoError(t, err)
	require.Len(t, *calls, 1)
	require.Equal(t, "get_utxos", (*calls)[0].Method)
	require.JSONEq(t, `["addr1","addr2"]`, string((*calls)[0].Params[0]))

	var entries []json.RawMessage
	require.NoError(t, json.Unmarshal([]byte(thunderUtxosJSON), &entries))
	require.Len(t, resp.Utxos, 3)
	for i, u := range resp.Utxos {
		require.Equal(t, string(entries[i]), u.Json)
	}
	require.Equal(t, &pb.ThunderUtxo{Json: string(entries[0]), OutpointKind: "Regular", Txid: "aa", Vout: 1, ValueSats: 5000, Address: "addr1"}, resp.Utxos[0])
	require.Equal(t, &pb.ThunderUtxo{Json: string(entries[1]), OutpointKind: "Deposit", Txid: "bb", Vout: 2, ValueSats: 700, Address: "addr2"}, resp.Utxos[1])
	require.Equal(t, "Coinbase", resp.Utxos[2].OutpointKind)
	require.Equal(t, uint64(0), resp.Utxos[2].ValueSats)
}

func TestAddressHandlerThunderInputLimits(t *testing.T) {
	proxy, calls := fakeThunder(t, nil)
	h := NewAddressHandler(&fakeAddressChain{})
	h.SetThunder(proxy)
	ctx := t.Context()

	_, err := h.ListThunderUtxos(ctx, &pb.ListThunderUtxosRequest{})
	requireCode(t, err, connect.CodeInvalidArgument)
	_, err = h.ListThunderUtxos(ctx, &pb.ListThunderUtxosRequest{Addresses: make([]string, maxAddressesPerCall+1)})
	requireCode(t, err, connect.CodeInvalidArgument)
	_, err = h.ListThunderUtxos(ctx, &pb.ListThunderUtxosRequest{Addresses: []string{""}})
	requireCode(t, err, connect.CodeInvalidArgument)

	_, err = h.SubmitThunderTransaction(ctx, &pb.SubmitThunderTransactionRequest{TransactionJson: "not json"})
	requireCode(t, err, connect.CodeInvalidArgument)
	_, err = h.SubmitThunderTransaction(ctx, &pb.SubmitThunderTransactionRequest{TransactionJson: `"a string"`})
	requireCode(t, err, connect.CodeInvalidArgument)
	_, err = h.SubmitThunderTransaction(ctx, &pb.SubmitThunderTransactionRequest{TransactionJson: `{"a":"` + strings.Repeat("x", maxThunderTxBytes) + `"}`})
	requireCode(t, err, connect.CodeInvalidArgument)
	require.Empty(t, *calls)
}

func TestAddressHandlerSubmitThunderTransaction(t *testing.T) {
	tx := `{"transaction":{"inputs":[{"Regular":{"txid":"aa","vout":1}}],"outputs":[],"proof":""},"authorizations":[]}`
	proxy, calls := fakeThunder(t, map[string]string{"submit_transaction": `"result":"dd"`})
	h := NewAddressHandler(&fakeAddressChain{})
	h.SetThunder(proxy)

	resp, err := h.SubmitThunderTransaction(t.Context(), &pb.SubmitThunderTransactionRequest{TransactionJson: tx})
	require.NoError(t, err)
	require.Equal(t, "dd", resp.Txid)
	require.Len(t, *calls, 1)
	require.Equal(t, "submit_transaction", (*calls)[0].Method)
	require.Len(t, (*calls)[0].Params, 1)
	require.Equal(t, tx, string((*calls)[0].Params[0]))
}

func TestAddressHandlerThunderErrors(t *testing.T) {
	tx := `{"transaction":{},"authorizations":[]}`
	ctx := t.Context()

	_, err := NewAddressHandler(&fakeAddressChain{}).SubmitThunderTransaction(ctx, &pb.SubmitThunderTransactionRequest{TransactionJson: tx})
	requireCode(t, err, connect.CodeUnavailable)

	rejection := "utxo double spent"
	proxy, _ := fakeThunder(t, map[string]string{
		"submit_transaction": `"error":{"code":-32000,"message":"` + rejection + `"}`,
		"get_utxos":          `"error":{"code":-32000,"message":"bad address"}`,
	})
	h := NewAddressHandler(&fakeAddressChain{})
	h.SetThunder(proxy)
	_, err = h.SubmitThunderTransaction(ctx, &pb.SubmitThunderTransactionRequest{TransactionJson: tx})
	requireCode(t, err, connect.CodeUnknown)
	var connectErr *connect.Error
	require.ErrorAs(t, err, &connectErr)
	require.Contains(t, connectErr.Message(), rejection)
	_, err = h.ListThunderUtxos(ctx, &pb.ListThunderUtxosRequest{Addresses: []string{"addr1"}})
	requireCode(t, err, connect.CodeUnknown)
	require.Contains(t, err.Error(), "bad address")

	down := sidechain.NewJSONRPCProxy("127.0.0.1", 1)
	h.SetThunder(down)
	_, err = h.ListThunderUtxos(ctx, &pb.ListThunderUtxosRequest{Addresses: []string{"addr1"}})
	requireCode(t, err, connect.CodeUnavailable)
}
