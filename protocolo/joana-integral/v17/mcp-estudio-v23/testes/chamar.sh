TOK="x.$(printf '{"client_id":"teste"}' | base64 -w0 | tr '+/' '-_' | tr -d '=').y"
H=(-H "authorization: Bearer $TOK" -H "content-type: application/json" -H "accept: application/json, text/event-stream")
curl -s "${H[@]}" localhost:8000/ -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}' >/dev/null
curl -s "${H[@]}" localhost:8000/ -d "$1"
