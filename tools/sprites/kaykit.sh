#!/usr/bin/env bash
# Pobiera darmowe modele KayKit (CC0, Kay Lousberg) z GitHuba i przygotowuje je do renderowania sprite'ów.
# Użycie: bash tools/sprites/kaykit.sh   →   potem: npm run sprites:kaykit
# Pliki trafiają do assets/models/kaykit (poza repozytorium); w repozytorium są tylko gotowe arkusze sprite'ów.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
OUT="$ROOT/assets/models/kaykit"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

fetch() { # repozytorium, katalog w nim
  local repo="$1" dir="$2" name
  name="$(basename "$repo")"
  echo "pobieram $name ($dir)"
  git clone -q --depth 1 --filter=blob:none --sparse "https://github.com/KayKit-Game-Assets/$repo.git" "$TMP/$name"
  git -C "$TMP/$name" sparse-checkout add "$dir" >/dev/null
}

fetch KayKit-Character-Pack-Adventures-1.0 addons/kaykit_character_pack_adventures/Characters/gltf
fetch KayKit-Character-Pack-Skeletons-1.0 addons/kaykit_character_pack_skeletons
fetch KayKit-Medieval-Hexagon-Pack-1.0 addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings
git -C "$TMP/KayKit-Medieval-Hexagon-Pack-1.0" sparse-checkout add addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/nature addons/kaykit_medieval_hexagon_pack/Assets/gltf/decoration/props >/dev/null

ADV="$TMP/KayKit-Character-Pack-Adventures-1.0/addons/kaykit_character_pack_adventures/Characters/gltf"
SK="$TMP/KayKit-Character-Pack-Skeletons-1.0/addons/kaykit_character_pack_skeletons"
HEX="$TMP/KayKit-Medieval-Hexagon-Pack-1.0/addons/kaykit_medieval_hexagon_pack/Assets/gltf"

cp "$ADV"/{Barbarian,Knight,Mage,Rogue,Rogue_Hooded}.glb "$OUT/"
cp "$SK"/Characters/gltf/Skeleton_{Minion,Warrior,Rogue,Mage}.glb "$OUT/"
PY="python3 $ROOT/tools/sprites/gltf2glb.py $OUT"
$PY "$SK"/Assets/gltf/Skeleton_{Blade,Axe,Staff,Crossbow,Shield_Small_A}.gltf
for c in blue red green yellow; do
  $PY "$HEX"/buildings/$c/building_{castle,barracks,home_A,lumbermill,tavern,blacksmith,market}_$c.gltf
done
$PY "$HEX"/buildings/neutral/building_grain.gltf
$PY "$HEX"/buildings/red/building_home_B_red.gltf "$HEX"/buildings/yellow/building_well_yellow.gltf "$HEX"/buildings/green/building_church_green.gltf
$PY "$HEX"/decoration/props/{barrel,sack,bucket_water,tent,flag_yellow,crate_A_small}.gltf
$PY "$HEX"/decoration/nature/{tree_single_A,tree_single_B,trees_A_small,trees_B_small,rock_single_A,rock_single_B,rock_single_C,rock_single_D,rock_single_E}.gltf
cp "$ROOT/assets/models/manifest.kaykit.json" "$OUT/manifest.json"
echo "gotowe: $(ls "$OUT" | wc -l) plików w $OUT"
