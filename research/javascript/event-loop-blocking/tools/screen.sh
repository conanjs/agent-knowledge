#!/bin/sh
# prints "locked" or "unlocked": the state of the macOS screen (browser labs need it unlocked)
if /usr/sbin/ioreg -n Root -d1 -a | tr -d '\n\t ' | grep -q '<key>IOConsoleLocked</key><true/>'; then echo locked; else echo unlocked; fi
