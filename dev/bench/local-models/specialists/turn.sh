#!/bin/bash
# One model at a time on this computer: turn.sh <command …> waits for /tmp/jmg-model-bench.lock, runs, and gives it back.
# Our want-specialists folder shows that we are waiting; after a turn we leave 15 s for anyone else who is waiting.
L=/tmp/jmg-model-bench; W=$L.want-specialists; M=/tmp/jmg-specialists-last-turn
others() { ls -d $L.want-* 2>/dev/null | /usr/bin/grep -v "want-specialists$" >/dev/null; }
if [ -f "$M" ] && others; then a=$(( $(date +%s) - $(stat -f %m "$M") )); [ $a -lt 15 ] && sleep $((15 - a)); fi
mkdir "$W" 2>/dev/null; trap 'rmdir "$W" 2>/dev/null' EXIT
until mkdir "$L.lock" 2>/dev/null; do sleep 1; done
trap 'rmdir "$L.lock"; touch "$M"' EXIT; trap 'exit 130' INT TERM
rmdir "$W" 2>/dev/null
"$@"
