#!/bin/bash
# Four overlapping crops (60% of each side) of every photo, for small faces:  tiles.sh <photos folder> <out folder>
mkdir -p "$2"; for f in "$1"/*.jpg; do n=$(basename "$f" .jpg); for x in 0 0.4; do for y in 0 0.4; do ffmpeg -v error -y -i "$f" -vf "crop=iw*0.6:ih*0.6:iw*$x:ih*$y" -q:v 2 "$2/$n-$x-$y.jpg" < /dev/null; done; done; done
