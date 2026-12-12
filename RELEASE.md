# Kehidupan MY · Day One release notes

This source snapshot targets the V1 repository at a10ec44. It includes the earlier Taman mobile work and the new home, room tour, save protection and Playbook. No personal game checkpoint is included. A fresh game starts with four items. Importing a two-item household keeps exactly those two items.

## Run and review

1. Run `node --test tests/sim_engine.test.mjs` with Node 22.7 or later. Run `python3 -m http.server 8765` from this directory and open http://localhost:8765/.
2. In Settings, import an exported V1 JSON. Verify the player, day, time, balance and item count before continuing. Confirm the clock stays paused and open Build → My furniture. Check that placements match the original.
3. At Home, inspect the parquet, grille windows, pedestal fan and batik furnishings. Inspect all three Interiors views and tap Done. Check that opening the tour pauses an ongoing action. On a phone, rotate or unfold, then switch back to Home.
4. Try a pending parcel from Playbook. Confirm the wallet increases by RM25 and the count drops by one. Verify the change survives reload. Check a free shower and meal, then place a planter on an empty tile. Export and reimport. Verify that Restore previous game swaps the current and backup saves.
5. Test a browser without WebGL. The software fallback uses simpler lighting. Check the device under sustained play before making performance claims. Leave Gemini and the proxy unset for a local-only test.

## Review branch

The source archive contains a full working tree. To bring it into a clean clone of the V1 repository, create a feature branch at a10ec44 and copy the contents of this folder into the clone. Review the diff and run the checks above before opening a pull request against main. If main has moved, reconcile later commits before merging. Keep private HTML exports, JSON checkpoints and credentials outside the public source tree.

## Save slots and rollback

The repository edition reads `kehidupan_my_save` only when `kehidupan_my_save_v2` is empty. The active V2 game and `kehidupan_my_before_import` recovery slot are device-local. A standalone personal copy uses its own two slots. Export progress before switching editions or clearing browser data. Changing back to V1 code on the same origin leaves V2 progress in its own slot. Use the original V1 file with V1. Future versions should migrate sequentially and preserve placed-item IDs, coordinates and rotation.
