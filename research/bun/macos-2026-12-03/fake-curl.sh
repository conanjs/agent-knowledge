#!/bin/sh
echo "fake-curl $*" >> "${CURL_LOG:?}"
exit 0
