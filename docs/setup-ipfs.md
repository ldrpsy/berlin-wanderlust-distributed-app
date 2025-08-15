# Setup go-ipfs for Local Dev

1) Install go-ipfs: https://ipfs.tech/docs/install/
2) Init repo:
   ipfs init
3) Edit ~/.ipfs/config and set CORS:

"API": {
  "HTTPHeaders": {
    "Access-Control-Allow-Credentials": ["true"],
    "Access-Control-Allow-Headers": ["Authorization", "Content-Type"],
    "Access-Control-Allow-Methods": ["GET","POST"],
    "Access-Control-Allow-Origin": ["http://localhost:8080","http://127.0.0.1:8080"]
  }
},

4) Start daemon:
   ipfs daemon --enable-pubsub-experiment

5) Open app at http://localhost:8080 (Docker) on each machine.