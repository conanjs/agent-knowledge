#!/bin/bash
# REST calls against tensorflow/serving:2.22.0 started with MODEL_NAME=my_model on port 8501.
B=http://localhost:8501/v1/models
run() { echo "\$ $*"; "$@"; echo; echo; }
run curl -s $B/my_model
run curl -s -d '{"instances": [[1.0, 2.0]]}' -X POST $B/my_model:predict
run curl -s -d '{"inputs": {"keras_tensor": [[1.0, 2.0], [0.0, 0.0]]}}' -X POST $B/my_model:predict
run curl -s -d '{"instances": [[1.0, 2.0]]}' -X POST $B/my_model/versions/1:predict
run curl -s -i -d '{"instances": [[1.0, 2.0]]}' -X POST $B/half:predict
run curl -s -i -d '{"instances": [[1.0, 2.0]], "inputs": [[1.0, 2.0]]}' -X POST $B/my_model:predict
run curl -s $B/my_model/metadata
