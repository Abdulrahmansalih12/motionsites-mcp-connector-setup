#!/bin/bash
# Bereitet die Originaldateien auf: tools/media.sh <ordner mit walk.mp4 idle.mp4 razor.mp4 street.png portraits.png>
set -e
R=$1; A="$(dirname "$0")/../assets"; F="ffmpeg -y -loglevel error"
X="-c:v libx264 -pix_fmt yuv420p -an -movflags +faststart"
$F -i $R/walk.mp4 -c copy -an -movflags +faststart $A/walk.mp4                                  # Original, für WebCodecs
$F -i $R/walk.mp4 -vf scale=1280:-2 $X -g 1 -crf 25 -preset slow $A/walk-seek.mp4               # nur Keyframes, für den Fallback
$F -i $R/idle.mp4 $X -crf 20 -preset slow -g 25 $A/idle.mp4
$F -i $R/razor.mp4 -vf "crop=iw/1.08616:ih,scale=1120:-2" $X -crf 23 -preset slow -g 25 $A/razor.mp4  # schwarze Balken weg
$F -i $R/razor.mp4 -vf "crop=iw/1.08616:ih,scale=1120:-2" -frames:v 1 -c:v libwebp -quality 80 $A/razor.webp
$F -i $R/street.png -vf scale=1600:-2 -c:v libwebp -quality 82 $A/street.webp
$F -i $R/idle.mp4 -vf scale=1600:-2 -frames:v 1 -c:v libwebp -quality 82 $A/chair.webp
$F -i $R/portraits.png -vf scale=1400:-2 -c:v libwebp -quality 82 $A/portraits.webp
ls -la $A
