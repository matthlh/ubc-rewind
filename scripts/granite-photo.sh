#!/bin/bash
# Makes the granite wall photo, public/textures/wall7_*.webp, from a photograph of the old library's own stone: the plain wall
# between the two windows of its north block. The photograph is by Daderot on Wikimedia Commons, who gave it to the public
# domain (CC0). Needs ImageMagick. The results are committed, so you only run this to change them.
set -euo pipefail
cd "$(dirname "$0")/../public/textures"
PHOTO="Irving_K._Barber_Learning_Centre_-_University_of_British_Columbia_Vancouver_-_DSC09305.jpg"
T=$(mktemp -d)
curl -sfL -A "Mozilla/5.0" "https://commons.wikimedia.org/wiki/Special:FilePath/$PHOTO" -o "$T/photo.jpg"

# Pull the wall square. Its size is judged by eye from the photo, about 4.15 m by 2.1 m, and one copy of the finished
# photo covers 3.8 m.
magick "$T/photo.jpg" -define distort:viewport=1118x560+0+0 \
  -distort Perspective "531,1742 0,0  1502,1810 1118,0  1512,2181 1118,560  519,2142 0,560" +repage "$T/strip.png"
# One stone in it is pink. Repeated across a whole wall it would give the copies away, so it is turned grey.
magick "$T/strip.png" \( -clone 0 -crop 100x40+940+203 +repage -modulate 98,12 \) -geometry +940+203 -composite "$T/strip.png"

# Make its ends meet: the last 94 pixels fade in over the first 94.
magick "$T/strip.png" -crop 94x560+1024+0 +repage \( -size 560x94 gradient:white-black -rotate -90 \) \
  -alpha off -compose CopyOpacity -composite "$T/tail.png"
magick "$T/strip.png" -crop 1024x560+0+0 +repage "$T/tail.png" -compose Over -composite "$T/a.png"
# The lower half is the same wall moved along, so the courses do not line up into columns.
magick "$T/a.png" -roll +470+0 "$T/b.png"
magick "$T/b.png" -crop 1024x512+0+0 +repage \( -size 1024x48 gradient:black-white -size 1024x464 xc:white -append \) \
  -alpha off -compose CopyOpacity -composite "$T/b-top.png"
magick "$T/b.png" -crop 1024x48+0+512 +repage \( -size 1024x48 gradient:white-black \) \
  -alpha off -compose CopyOpacity -composite "$T/b-bottom.png"
magick -size 1024x1024 xc:black "$T/a.png" -compose Over -composite "$T/b-top.png" -geometry +0+512 -composite \
  "$T/b-bottom.png" -geometry +0+0 -composite "$T/tile.png"

magick "$T/tile.png" -quality 82 wall7_diff.webp
# Bumps. The mortar is the warm colour, so red minus blue picks out the joints, and the stones stand forward of them.
magick "$T/tile.png" \( -clone 0 -channel R -separate \) \( -clone 0 -channel B -separate \) -delete 0 \
  -compose MinusSrc -composite -blur 0x1 -level 2.5%,6% -negate -blur 0x2 "$T/joints.png"
magick "$T/tile.png" -colorspace Gray -blur 0x1.2 "$T/joints.png" -compose Blend -define compose:args=70,30 -composite "$T/high.png"
slope() { # which way to move the picture, and the two signs: how fast the height changes across one pixel
  magick "$T/high.png" \( -clone 0 -roll "+$1" \) \( -clone 0 -roll "-${1/+/-}" \) -delete 0 \
    -compose Mathematics -define compose:args="0,$2,$3,0.5" -composite "$4"
}
slope 1+0 -3 3 "$T/red.png"
slope 0+1 3 -3 "$T/green.png"
magick "$T/red.png" "$T/green.png" \( +clone -fill white -colorize 100 \) -combine -quality 82 wall7_nor.webp
# Shade, roughness and metal: no extra shade, rough, not metal.
magick -size 1024x1024 xc:'rgb(255,224,0)' -quality 82 wall7_arm.webp
rm -r "$T"
node ../../scripts/small-pictures.mjs
