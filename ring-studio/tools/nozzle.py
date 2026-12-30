"""Adds the settings for a 0.2 mm nozzle to model/settings.json ("fine": what changes from the 0.4 mm settings).
Base: Bambu's own profiles for the P1S, 0.14 mm layers. The art lies on the bed, so thicker layers cost no detail there.
Kept from the ring's settings: no brim, 10 % infill, Arachne, and what closes gaps in the first layer (more overlap, thinner lines allowed). Not kept: bridge flow and speed, tuned for 0.4 mm.
Run from ring-studio: python tools/nozzle.py"""
import json

BBL = "C:/Program Files/Bambu Studio/resources/profiles/BBL/"
PROCESS, OLD = "0.14mm Standard @BBL X1C 0.2 nozzle", "0.20mm Standard @BBL X1C"
MACHINE, FILAMENT = "Bambu Lab P1S 0.2 nozzle", "Bambu PLA Basic @BBL X1C 0.2 nozzle"
KEEP = ["brim_type", "infill_wall_overlap", "min_bead_width", "skeleton_infill_density", "skin_infill_density", "sparse_infill_density", "sparse_infill_pattern", "wall_generator"]


def profile(kind, name):
    d = json.load(open(f"{BBL}{kind}/{name}.json", encoding="utf8"))
    out = profile(kind, d["inherits"]) if d.get("inherits") else {}
    for i in d.get("include", []): out.update(profile(kind, i))
    out.update(d)
    return out


file = json.load(open("model/settings.json", encoding="utf8"))
ours, fine = file["settings"], {}
for kind, new, old in (("process", PROCESS, OLD), ("machine", MACHINE, "Bambu Lab P1S 0.4 nozzle"), ("filament", FILAMENT, "Bambu PLA Basic @BBL P1S 0.4 nozzle")):
    a, b = profile(kind, old), profile(kind, new)
    for k, v in b.items():
        if k in ours and k != "name" and a.get(k) != v: fine[k] = v
    if kind == "process":
        fine["print_compatible_printers"] = b["compatible_printers"]
        for k in ("bridge_flow", "bridge_speed"): fine[k] = b[k]
fine.update(print_settings_id=PROCESS, printer_settings_id=MACHINE, filament_settings_id=[FILAMENT], inherits_group=["", "", ""],
            different_settings_to_system=[";".join(sorted(KEEP)), "", ""])
for k, v in fine.items():
    if isinstance(v, list) != isinstance(ours[k], list) or (isinstance(v, list) and k in file["perFilament"] and len(v) != len(ours[k])): raise SystemExit(f"{k}: {ours[k]} -> {v}")
file["fine"] = fine
json.dump(file, open("model/settings.json", "w", encoding="utf8", newline="\n"), separators=(",", ":"), ensure_ascii=False)
print(len(fine), "settings:", ", ".join(fine))
