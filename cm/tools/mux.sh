#!/bin/zsh
# Join build/video.mp4 and build/mix.wav into the final short, with the
# audio set to -14 LUFS (the usual level for short-video platforms).
set -e
cd "$(dirname "$0")/.."
out=${1:-build/Yonaki-CM.mp4}
lufs=$(ffmpeg -hide_banner -nostats -i build/mix.wav -af ebur128 -f null - 2>&1 | awk '/^ *I:/{v=$2} END{print v}')
gain=$(python3 -c "print(round(-14 - ($lufs), 2))")
echo "measured ${lufs} LUFS -> gain ${gain} dB"
ffmpeg -v error -y -i build/video.mp4 -i build/mix.wav -map 0:v -map 1:a -filter:a "volume=${gain}dB" \
  -c:v copy -c:a aac -b:a 256k -ar 48000 -movflags +faststart "$out"
echo "wrote $out"
