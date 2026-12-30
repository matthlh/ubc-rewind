#!/bin/bash
# Downloads the surface photos and sky used in the 3D walk. All are from Poly Haven, CC0.
# Needs ImageMagick. Only the walls use the third map (shade, roughness, metal). The results are committed, so you only run this to change them.
set -euo pipefail
cd "$(dirname "$0")/../public" && mkdir -p textures && cd textures
UA="Mozilla/5.0"
get() { # id, name, and any maps beyond colour and bumps
  for file in diff nor_gl ${3:-}; do
    curl -sf -A "$UA" "https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$1/$1_${file}_1k.jpg" -o "tmp.jpg"
    magick tmp.jpg -resize 1024x1024! -quality 82 "$2_${file%%_*}.webp"
  done
}
get concrete_layers_02 wall0 arm      # board-formed concrete
get concrete_wall_008 wall1 arm       # smooth concrete
get red_bricks_04 wall2 arm           # red brick
get red_brick_03 wall3 arm            # dark brick
get white_sandstone_bricks wall4 arm  # stone
get painted_plaster_wall wall5 arm    # plaster and panels
get japanese_cedar_planks wall6 arm   # cedar
get leafy_grass grass
get asphalt_04 asphalt
get concrete_pavement_02 paving
get brushed_concrete concrete
get tarred_gravel gravel
get forest_leaves_03 leaves
SKY=kloofendal_48d_partly_cloudy_puresky
curl -sf -A "$UA" "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/${SKY}_1k.hdr" -o sky.hdr
gzip -9nf sky.hdr # web hosts may not compress a .hdr
curl -sf -A "$UA" "https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${SKY}.jpg" -o tmp.jpg
magick tmp.jpg -resize 6144x3072! -gravity north -crop 6144x1600+0+0 +repage -quality 84 sky.webp
rm tmp.jpg
# wall7, the granite, is not from Poly Haven: scripts/granite-photo.sh makes it from a photograph of the building.
node ../../scripts/small-pictures.mjs
