# Heist game roadmap (the big unattended run)


## Style guide (keep to this)
- The new UI is the look to match: the computer (shop, bank), the main menu and the loading screen. Flat translucent black, square corners, thin borders, condensed Bahnschrift type, blue accent (#2f62d6 / #6d9bff). No gradients, nothing that looks "AI-made".
- The character models are the look to match for 3D: soft, rounded, low-poly shapes in muted matte colours. New props (gear, tools, bags) should sit next to the bodies and the duffel bag without looking out of place: no shiny, busy, high-contrast or toy-like colour schemes.

## Fix pass (2026-12-06, twentieth round)
- Gas station: the far treeline stays well behind the store now (x 52+ along the lot), street trees keep 4 m clear of the lot, and a few trees line its edges instead.
- Variety: five kinds of tree (round, oak, pine, poplar, birch) with their own sizes and shades, irregular gaps and setbacks, trees out back of some houses, bushes. Houses pick one or two storeys or a long ranch, the ridge along the street or a gable to the front (with an attic window), pitch, overhang, colours (more siding, brick, roof and door colours, each tinted a little), window size and spacing, shutters, a porch with posts and a roof, an attached garage with a panelled door, a driveway and maybe a bin, a picket fence or a hedge. Fire hydrants on the sidewalks. The treeline has gaps and pines.
- Pedestrians: 5 sidewalk walkers (was 8), each on its own 40 m stretch, so they're spread out.
- Car: no exhaust tips, side mirrors, or the grey projector and amber marker squares on the headlights (models/car_blend.py, rebuilt). Steering is easier: much less lock lost with speed (0.6 / (1 + v/20), was 0.55 / (1 + v/6)), quicker to respond, and the front tyres grip harder than the rears. About 60 deg/s of turn at 24 and 40 km/h.
- H: headlights (lenses glow, tail lamps brighten, two spotlights, a soft beam painted on the road). Hide help moved to J. Tab opens the weapon wheel like Q.
- Hints on the right of the screen with a key cap and a symbol each: the car controls while driving (headlights shown on/off), the duffel bag's controls while carrying it.
- Chromebook graphics (new setting): no grass tufts, no real lights (the painted light pools and beams stay), textures off, and the resolution capped at 70%.

## Town, night and run (2026-12-06, nineteenth round)
- Run cycle reworked (Char.animate): each leg on its own phase with a quick swing through and a high knee when running, the knee folding up in the swing with a small give on landing, toes pointing down on push-off and up to land, arms swinging a touch behind the legs with pumping elbows and a little across the body, the hips dropping on each footfall and tilting and turning with the stride, the chest leaning into a run and counter-twisting, and the head holding the eyes level.
- Boots: the robber's boot shaft is built on the shin now (models/people_blend.py shoe(..., shin=)), so it bends with the leg instead of swinging off it with the foot. All people models rebuilt.
- Town, after refs/night-town-reference.webp: the plain blocks are replaced by houses (brick or painted lap siding, pitched shingle roofs with white fascia, chimneys, trimmed windows with muntins, some lit, a front door with a porch light, a step, a path to the sidewalk and a mailbox). Streetlights down both sidewalks every 24 m. Round leafy trees (lumpy crowns), a dark treeline far behind the houses, and 6000 instanced tufts of long grass on the lawns.
- Night (new setting, on by default): navy sky with stars, cool moonlight, warm light pools and halos under the streetlights (additive, no lights), lit windows and porch lights; real point lights only for the three streetlights nearest the camera, the store inside and the canopy. Unticking Night gives the daytime look back.
- Textures reworked clean (WORLD_FX): no cracks, oil, patches, stains or streaks. Even fine grain on asphalt, crisp road paint, concrete slabs with neat joints, soft two-tone grass and leaves; on the houses tidy brick courses, lap-siding boards and staggered shingles. People, duffel and guns get a much fainter grain.

## Fix pass (2026-12-06, eighteenth round)
- Shotgun aimed in first person: the left arm couldn't reach the pump (0.75 m from the shoulder, the arm reaches about 0.58 m), so the sleeve floated short of the gun. In first person only, solveArm now scales the arm up (up to 1.45x) to reach; it's reset to 1 every frame. The ADS spot is a little lower and further right ([-0.04, -0.15, 0.34]) so less of the stock comes up past your eye.
- People talk more. bark(n, key) puts a line over that person's head (say/speak take an optional speaker). Hands up, kneeling or in a corner: pleas every 5 to 12 s (the clerk has their own). Fleeing: panic lines. Walking past within 5 m: a greeting, or a nervous line if you have a gun out. Wounded on the ground: words with the groans (leg lines for leg wounds), groans more often. Hit but still standing: a yelp. Someone killed: a person within 14 m reacts.

## Fix pass (2026-12-06, seventeenth round)
- Pistol reload: the left hand no longer goes through the gun. It swings out to the left round the right hand on its way to the magazine and back (OUT waypoint), and holds the magazine by the fingertips with the hand well below the grip (PALM y -0.145; the arm's gloved hand reaches about 13 cm up from its anchor). The gripping glove stays on until the hand actually leaves the gun, so the loose hand doesn't overlap the right hand at the start and end.
- Clerk: with a gun out near them in the store, a clerk with their hands up gives in and opens the register (after 0.8 s if compliant, 3 s if not). Before, a clerk who had already put their hands up never opened it unless told to.
- Getting shot: a torso hit puts people down 85% of the time (was 55%), a leg hit 80% (was 55%), an arm hit 35% (was never).

## Fix pass (2026-12-06, sixteenth round)
- Pistol sights: the rear block is smaller (12.5 x 6.3 mm, was 17 x 7.5), its notch 5.2 mm, with smaller white dots. The front post is taller (top 1.2 mm higher) and a little wider, with its dot recentred. The pistol ADS height follows the new front post top (-0.0947).
- Pistol slide: slimmer and boxier, half-width 11.5 mm (was 13.2, now flush with the frame), with a smaller top chamfer and edge bevel.

## Fix pass (2026-12-06, fifteenth round)
- Gloves are a lighter brown (0x4a443c, was 0x2d2a27); later made greyer and a touch darker (0x403e3b).
- Pistol: the old rear sight is back (the block with the U notch, grooves and white dots from round twelve). The grey striker plate, its lip and the two pins on the back of the slide are removed; only the ridges remain.
- Shotgun in first person: the low-ready tilt is scaled down (pitch x0.45, yaw and roll x0.2), so the gun points forward with the muzzle just dipped instead of swinging across the view with the stock rising like a fin. Third person is unchanged.

## Fix pass (2026-12-06, fourteenth round)
- Pistol: the red cocked-indicator dot on the back is gone. The view down the sights is cleaned up: the backs of both gloved hands are rounded and capped (they were flat slabs), the trigger finger is two bones coming off the hand, and both thumbs lie forward along the left side of the frame (a thumbs-forward grip).
- Firing from the low-ready raises the gun into the hip position first (about 0.1 s) and the shot goes off there, instead of firing while it's still pointed down.

## Pistol remake (2026-12-06, thirteenth round)
- models/pistol_blend.py is rebuilt from the user's photo (saved as refs/pistol-reference.jpg). The outline is traced from the image (1 px = 0.2 mm): slide with bevelled nose and 7 + 7 serrations, sights (white dot, white U rear), dust cover with its rail groove, squared trigger guard, trigger with safety blade, takedown lever, slide stop, magazine release, pins, beavertail, a 22 deg grip with stippling (a smooth oval left for a badge) and a flared base plate. No brand logos or roll marks. The back-of-slide detail from round twelve is kept.
- The grip is shorter than the old one, so the gloves are refitted (squeezed up the grip, pinky under the magazine) and index.html's pistol muzzle, port, grip and support spots, MAG_AXIS and MAG_BASE follow the new model. 11.5k tris (5.3k of them stipple).

## Fix pass (2026-12-06, twelfth round)
- Pistol: the back of the slide (what you see down the sights) gets detail: a grey striker cover plate with a red cocked-indicator dot and two pins, lighter ridges across the upper back face, a bigger rear sight with grooves and white dots, and a beavertail tang with a pin under the slide.
- Duffel: further left (top centre (-0.05, 0.03, -0.26)), resting flat on the back with its bottom tucked in (pitch -0.08), the left end tilted up a little (roll 0.12), yaw 0.05. The strap and rings are refitted.
- Shotgun: picking it out of the bag draws it straight into your hands (no sling-then-pick-again step).
- Shotgun aim sits further forward, lower and to the right: first person [-0.03, -0.13, 0.34], third person [-0.11, -0.22, 0.32].

## Fix pass (2026-12-06, eleventh round)
- Reload: the left glove is part of the gun model, so it stayed on the gun while the arm went for the magazine, and the mag was handled by a bare wrist. While reloading, that glove is hidden and the arm's own hand does the work (pistol and shotgun).
- Cash grab: the hand carries the detailed banded bundles now, not a green box. The pile the clerk slides over, and the cash in the till, are separate bundles: each of the 4 trips takes the next one off the top. Letting go of E early puts them all back. The hold is 2 s (was 1.5) so the four trips fit.

## Fix pass (2026-12-06, tenth round)
- F puts what you're holding (pistol or shotgun) in the duffel. The wheel then shows it as "in the bag · take out". Picking the pistol puts it straight back in your hand. The shotgun goes back on your sling, as before. Near the open trunk, F still closes the trunk. A pistol left in the bag goes into the trunk with it and comes back when you take the bag.
- The duffel is carried like in the user's photo: high across the back, near level, offset to the right with the right end a little round the side, and the strap going straight up the back over the left shoulder. The look is a mix of the old and new bags: the old rounder, stuffed body and single end pocket, plus the new front pocket, buckled straps and piping. (Before that, it was rebuilt after the photo: a boxier black holdall, a padded front pocket with bound edges and its own zip, two straps with side-release buckles over it, piping round the ends, zipped end pockets, strap tabs, and a black shoulder strap. The old backpack straps are gone. The bag material now has a dull nylon sheen.)

## Fix pass (2026-12-05, ninth round)
- The real cause of the spinning heads: the walk animation reset every joint each frame except the neck. Flinches piled up, turning heads about 180°, and the "hands and knees" head tilt stayed on after getting up. Now the neck is reset like the rest.
- Body shots (chest, belly, hips) knock people down 55% of the time even when they aren't badly hurt.
- On the ground, people grab where they were shot: both hands to the chest or the gut, hands down to the hips, the leg drawn up for a leg wound, and the other hand on an arm wound.
- Saved the user's night-town reference (realistic grass, streetlights, brick house) to refs/night-town-reference.webp for later.

## Fix pass (2026-12-05, eighth round)
- Ragdolls: the belly and chest are now welded to the pelvis, the same way the head is. The waist ball joints had no limits, so a chest shot twisted the torso up to 140° and swung the head round. Now the twist stays under 0.13 rad.
- The shotgun stays in its idle low-ready while sprinting instead of going up over the shoulder. The pistol still has its sprint pose.
- The user finds the textures setting too dirty-looking. Leave it alone until they bring it up.

## Textures rework (2026-12-05, seventh round)
- The Textures setting now gives each kind of surface its own look. Roads get cracks, worn tyre tracks, oil streaks, patches and worn-through paint. Sidewalks get slab joints and stains. Walls get bricks with mortar, plaster grain and rain streaks. Windows get a sky reflection. Grass and leaves get two-tone patches.
- Guns get a fine grain and more shine when it's on.
- Frame time is the same with it on or off (about 10 ms).
- ragdoll.html is deleted. The `?ragdoll` mode inside index.html is still there.
- Next: the run animation.

## Fix pass (2026-12-05, sixth round)
- **Duffel:** across the small of the back, its right end wrapped round the right hip, its left end tilted up; the strap was rebuilt to match. The trunk lining is mid-grey, so the black bag shows in the trunk.
- **Settings** only show on the first start screen; clicking away later just shows "Click to play".
- **Face view:** you can shoot in it; bullets go from your eyes the way your body faces.
- **Keys 1–9** pick that weapon-wheel slot (1 pistol, 2 shotgun, 3 unarmed).
- **Ragdoll heads** are welded to the chest: they move with it and can't spin (measured: at most 0.23 rad of give).
- **Reload** goes straight from the low-ready into the reload hold and back, never up through the aim pose.

## Fix pass (2026-12-05, fifth round)
- **Duffel:** hangs lower, at the right hip, turned to wrap round it; the strap was rebuilt to match.
- **Holster:** placed from the pelvis mesh's measured width, so it sits on the hip in every art style.
- **Pistol reload:**
  - the left hand takes the empty by its base, strips it and flings it away (it flies and lands);
  - the left hand then takes a fresh one from the vest and seats it; the right hand holds the gun low and tilted throughout;
  - first person keeps it in view.
- **Cash grab:** while you hold E at the register, the left hand goes back and forth between the money and the bag with a bundle; the right hand keeps the gun.
- **Clerk** only opens up on their own once you're inside the store.
- **No more kneeling surrender:** people who give up stand with their hands up.
- **Face view:** you can aim (RMB) in it, but not shoot.
- **Car** grips a little less.
- **Trunk:**
  - F closes it while the bag prompt is up;
  - the bag can go back while you keep the shotgun (slung or drawn);
  - a shotgun still in the bag goes back with it.
- **Shotgun** only comes out through the weapon wheel (key 2 removed).
- **Ragdoll range:** `ragdoll.html` (or `index.html?ragdoll`):
  - everyone stands in two rows on the road as targets, and they don't run;
  - keys: N to line them up again, K for slow motion, U to heal.
- **Models session:** redesigning the shotgun (synthetic pump, shorter) and fixing the trunk (wheel-well tubs, liner, no interior mirror).

## Fix pass (2026-12-05, fourth round)
- **Camera:**
  - third person sits lower and further to the right;
  - V cycles first person → third person → face view (in front of you, looking at your face; no shooting in it).
- **Aiming in third person:** the gun is held down and to the right of the face, not in front of it.
- **Shotgun on the back** lies flat on its side; its sling was moved to match.
- **Duffel:** shorter strap, rides against the back above the right hip, tilted slightly sideways; it can't swing into the body.
- **Settings → No faces:** leaves eyes, brows and mask holes off everyone (reloads).
- **Pistol:** rebuilt to look like a polymer striker-fired pistol: raked front and rear serrations, a smaller port, steel sights, a rail with a slot, a squared trigger guard with an undercut, a trigger with a safety blade, slide-lock levers and a takedown tab, stippled grip panels, a flared magwell, and a matte black slide on a grey-black frame. 4.3k tris (was 3.1k); muzzle and port unchanged.
- **Shotgun:** redesigned as a black synthetic pump gun, about 15% shorter (muzzle now at z 0.58, was 0.70). It has a one-piece stock with a short raked pistol-grip wrist, a ribbed recoil pad, a plain barrel with a bead, a magazine tube with a cap and sling stud, a round trigger guard, and an 8-groove forend. 4.0k tris, the same as before.
- **Car trunk:** closed wheel tubs over the rear arches (no more tyres showing through the trunk or the back of the cabin), carpet lining on the floor, sides and back, two tie-down loops and a trunk lamp. The interior rear-view mirror is removed. 7.3k tris (was 7.1k).

## Fix pass (2026-12-05, third round)
- **Low-poly is the default look.** Realistic, Cartoon and Comic are still in Settings.
- **Performance** (for Chromebooks):
  - each person is one skinned mesh, one draw call instead of 14; the part meshes still drive it and still take the bullets;
  - people behind the camera or past 85 m aren't drawn;
  - the store's interior (shelves, stock, fridges) is only drawn within 40 m;
  - the car is down to 7k triangles from about 20k.
  - Street view measured on the dev PC: 134 → 53 draw calls, 132k → 89k triangles, 2.35 → 1.35 ms per frame.
- **Car cleanup:**
  - removed: the chrome belt line, arch trim, fog lamps, intake, front plate, rear reflectors and indicators, plate text, grille slats and badge, roof brake light, antenna, tread blocks;
  - fixed: slim C-pillars along the rear glass, side mirrors turned the right way (wide, rounded, with glass), lower rear seat with a parcel shelf (no dark bar at the rear window);
  - wheels: hollow tyres with the rim and spokes set back inside, for depth.
- **Gun handling:** at rest the gun sits at the low-ready, muzzle down across the body. It comes up when you aim (RMB) or fire, and stays up 1.5 s after a shot.
  - Aiming in third person: pistol two-handed at eye level with arms out; shotgun shouldered with a cheek weld.
  - In first person the lowered gun stays at the bottom of the view.

## Fix pass (2026-12-05, second round)
- **Art styles:** Settings → Characters: Realistic, Low-poly (faceted), Cartoon (big head, hands, feet and eyes), Comic (heroic build, cel shading, ink outlines). Built by `models/styles_blend.py`, which reuses the `people_blend.py` lofting; same skeleton, so ragdolls and animations work in every style. Changing it reloads the page.
- **Animation blends:** going from ragdoll to an animation used to slide each part separately and snap at the end (a quaternion aliasing bug). It now blends joint by joint, so the body stays in one piece.
- **Getting up:** in two moves. Face down: hands and knees, then kneeling. Face up: sit up, then squat.
- **Down and crawling:** hands stay on the ground (no waving), forearms flat when scooting on the back, smaller squirms, groans far less often.
- **Deaths:** shoves are mostly on the part that's hit and capped, so a point-blank shotgun drops someone instead of launching them. Measured: pistol 0.25 m, shotgun at 3 m 0.7 m.
- **Leg shots trip people:** always when running, about half the time otherwise. They get back up later.
- **Fleeing** people steer round walls, cars and shelves; they cower if boxed in. Tested: no wall crossings.
- **Player:** gloved wrists close the gap between sleeve and gun glove; the shotgun draw swings round the right side of the head, not through it.
- **Guns:** crisp single-chamfer edges instead of round bevels (less "bubbly").
- **Car:** panel seams, trim, slatted grille, lamp housings and markers, fog lamps, plates, wipers, antenna, fuel door, exhausts, arch trim, rockers, interior bits; wheels with tread, lug nuts, discs and calipers.
- **Ammo:** the duffel restock is gone; you start with more spare.

## Status: done (2026-12-05)
Every step below was built and checked in the browser. What exists now:
- **Damage:** the pistol downs someone in about 3 body shots (tested: kneel, then down, then dead), headshots kill, shotgun falloff, wounded people crawl and groan, hit markers.
- **Live ragdolls:** they keep muscle tone that fades with health. Dead ones go limp.
- **Five Blender people** (`models/people_blend.py`): robber (player), male civilian, female civilian, clerk, hoodie. Lofted from shaped cross-sections: no spheres, no cone limbs, no enlarged chests.
- **Look pass:** filmic tone mapping, sky gradient and haze, a warmer sun, contact darkening at the floor, muted colours.
- **Guns:**
  - the shotgun is rebuilt in Blender (`models/shotgun_blend.py`) with gloved hands;
  - the pistol has a real magazine;
  - draw animations, the pump after every shot, recoil with camera kick, shells out of the side.
- **Ammo:** R reloads. The pistol drops its magazine and seats a fresh one from the vest. The shotgun loads shell by shell, and LMB stops the reload. HUD in the bottom right. More spare ammo instead of the duffel restock (7 spare mags, 42 shells).
- **Slings:** the duffel hangs cross-body and swings. The shotgun rides on its own sling.
- **Blood:** splats on the walls behind people, pools under people who are down, and trails behind people who crawl.
- **Store and forecourt:** one Blender model, `models/store_blend.py` (about 55k triangles, 2 draw calls), same layout and walking routes. It adds:
  - stocked shelves and lit fridges;
  - the cigarette wall and a detailed counter;
  - coffee and slushie machines, an ATM;
  - drop ceiling, brick, canopy;
  - pumps with hoses, bollards, ice chest, propane cage;
  - posters.
- **Settings** (on the pause screen, saved in the browser): "Textures (experimental)" adds a procedural grain to the town, the store and people. It is off by default.
- **Surprise:** a security camera in the store with a live feed on a monitor over the counter. Shoot the camera and the monitor goes to "NO SIGNAL". The robbery-complete banner says whether you were caught on camera.
- **Fix:** the automatic resolution scaler could only ever lower the resolution on a 60 Hz screen, so after one stutter the game stayed blurry. It now climbs back at 55 fps or better.

Notes:
- No Blender MCP was connected, so every model was built with headless Blender scripts (`models/*_blend.py`). Rerun a script to rebuild its `.glb`.
- Not changed: the first-person eye height.
- Not tested on a real Chromebook. The scene is about 95k–120k triangles and 90–140 draw calls, and the resolution scaler handles slower machines.


The order is the order I'll build it in. Every step gets checked in the browser with screenshots before the next one starts. Throughout: it has to stay smooth on the school Chromebook.

## Your answers
- **Damage depends on the gun.** The pistol takes about 3 body shots and a headshot kills. A close-range shotgun blast usually downs or kills, and it gets weaker with distance.
- **Style:** start with realistic low-poly. Build test models (3, or 5 if there's time) so you can compare them and choose.
- **Blood:** it only has to run on a Chromebook; it doesn't need to be school-appropriate. Make it noticeable on walls (splats), with pools under bodies and a hit puff on impact.
- **Ammo:** limited, with reloads. The pistol holds 15 in a magazine, the shotgun 6 shells loaded one by one, spare ammo shows on the HUD, and you refill from the duffel.
- **Blender:** use the Blender MCP if it's connected; otherwise keep building with Blender scripts as before.

## 1. Gunplay: not every shot kills
- **Health:** every person gets a health value, and damage depends on where the bullet lands: head, chest/belly, arms or legs.
- **Hit reactions:** a person who is shot but still alive flinches. A leg hit makes them stumble or limp, and an arm hit makes them drop their hands.
- **Wounded and down:** when health is low, people collapse into a "wounded" state. They lie there alive, groan, clutch the wound and try to crawl away. Another shot finishes them.
- **Hit feedback:** a small hit marker on the crosshair, a slightly different one for kills, and a hit sound.

## 2. Ragdolls with muscle tension
- **Live ragdolls:** a ragdoll that is still alive (knocked down, wounded, run over) keeps muscle tone. Joints are motor-driven toward a protective pose: arms come in, knees bend, the head is held up off the ground. Over a few seconds they curl, roll and try to push themselves up.
- **Dead ragdolls:** these stay fully limp, as now.
- **Fading tension:** tension drops as health drops, so badly wounded people sag more.

## 3. New characters, and an end to the "Lego" look
**Why it looks like Lego now:**
- every body part is a separate box or capsule with hard seams
- flat shading
- ball heads and ball hands
- the same chunky proportions on everyone

**What I'll change:**
- **Three new character models built in Blender**, with no sphere heads or ball hands:
  1. **The robber (the player):** tactical jacket, gloves, a mask with real head shape.
  2. **A male civilian.**
  3. **A female civilian:** realistic, not exaggerated. The clerk is one of the civilians in a store uniform shirt.
- **How the models are built:** each body part is a shaped mesh, with tapered limbs, a real head and neck, shaped hands, shoes and clothing folds. The parts overlap at the joints so there are no visible seams.
- **Shading and lighting:** smooth shading on characters. The scene lighting gets a slightly warmer sun, softer ambient light and gentle fog. There's no costly post-processing, because of the Chromebook.
- **Variety:** colours and hair on the civilians still vary randomly.

## 4. Gun animations
- **Shotgun draw:** a real path up over the right shoulder. The pump racks at the end of the draw and visibly pumps after every shot.
- **Pistol draw:** clears the holster, turns forward and punches out, with a small settle at the end.
- **Recoil:** better, with a little camera kick. The shotgun throws its shells out of the side.
- **Reload:** R reloads, with magazines for the pistol and shells loaded one by one for the shotgun, plus ammo on the HUD. (Depends on your answer.)

## 5. Store and gun detail
- **Store:** built in Blender as one model. Shelves full of different-shaped products, a drink fridge with lit doors, a slushie machine, a coffee station, an ATM, ceiling tiles and light panels, floor tiles, posters, a security camera, a lottery display behind the counter and a better counter with a cigarette rack. Outside: the canopy, the pumps, signs and a price board.
- **Guns:** the shotgun gets rebuilt in Blender, and the pistol gets small detail passes.

## 6. Bag and shotgun on slings
The duffel is worn cross-body on a single shoulder sling (over the left shoulder, bag at the right hip), instead of as a backpack. The shotgun hangs on its own sling across your back. Both swing a little when you move.

## 7. Surprise feature
I'll keep this one a surprise. It won't change anything that already exists; it's only added on top.

## Twenty-first round (done)
- The right-hand control panel is gone. Instead, one "Hint:" line at the bottom shows only when it's useful: press H when it's dark in the car, driving keys for a few seconds, Tab for the bag, aim at the clerk, stow the bag, flee the cops.
- Talking (T) is removed. Pointing a gun at the clerk, or just being armed near them in the store, makes them open the register in under a second.
- People react differently: about 40% run (customers run out the door), 25% drop to the floor, the rest put their hands up.
- A runner with a phone who gets about 22 m away calls 911. The call takes 5 s, and you can stop it by shooting them or aiming at them. About 30 s later a patrol car drives in with lights and a siren. If you're within 45 m of the station when it arrives: BUSTED, and the game restarts. If you're farther away with loot: GOT AWAY.
- Headlights: the painted beam fades on every side (no hard rectangle) and sits closer to the car.
- Night is a bit brighter.

## Twenty-second round (done)
- Hideout: a garage at the south end of the street (right side). You start inside with the car facing the open roll-up door. It has a workbench and pegboard, shelves, oil drums, a couch and table, and lights that are always on.
- Job board on the back wall (E): the town map pinned next to the job note and your bank total. M opens the same screen from anywhere: a live map (you, your car, the police car) with the job list. Press Enter to take the job.
- A taken job puts a yellow marker over the store, and then over the hideout once you have the cash. The job finishes when the loot gets back to the hideout, either in the trunk with the car parked inside or carried in the bag. That banks the money in this browser (localStorage heist.save). Enter on the board then starts a new night.
- Menu: a title screen (Play, Settings, Controls) that becomes the pause menu on Esc (Resume, Settings, Controls, Restart the night). Settings can now be changed mid-game. The top-left help box moved into Controls.

## Twenty-third round (done)
- No muzzle-flash shape in front of the gun.
- Runners in the store follow their way out first (before, the flee code ignored the route), through whichever door is further from you. Outside, everyone runs.
- The back door opens: the wall and model have a real gap, and the door swings out on a hinge. E opens or shuts it, and it opens by itself for anyone walking through.
- Calling the police: the phone comes out (lit screen, held up in front of the face), then goes to the ear. A beep and a red banner at the top give the caller's distance. After the call, the banner shows how long since the police were called, then how long since they arrived.
- Marker: a turning diamond (shows through walls) over a pulsing ground ring with a faint beam. It fades out within 6 m and moves to the hideout once you have the cash.
- Trunk lid resized to sit flush in the opening (it was a thick slab floating over the deck).
- Top right: just the duffel bag picture (when you carry it, with the loot beside it) and your bank in green. New UI font (Bahnschrift, Windows' built-in DIN-style font); the money uses Impact.

## Twenty-fourth round (done)
- HUD made less cartoony: the money sits above the bag and uses the UI font in a muted green with no outline. The bag is a flat grey shape. The police banner is a dark strip with a coloured edge and small capital labels (no emoji). The ammo counter is clean numbers with a small weapon label.

## Twenty-fifth round (done)
- Hideout rebuilt about twice the size (26 × 23 m), with a 5.2 m ceiling on steel beams, a dark band round the walls and a lamp over the door.
- Eight parking bays (four per side): yellow lines, wheel stops, numbers painted at the lane end. Your car starts backed into bay 4. Two more of the same car, in green and maroon, are parked in bays 2 and 7 (just for show).
- The map moved from the wall to a planning table at the back: the papers lie on the tabletop, with a long lamp over it, stools, a mug and a radio. E at the table opens the plans.
- A gun wall behind the table: 9 shotguns and 14 pistols on a lit slat panel, ammo boxes on a cabinet under it. E there restocks both guns (full mags and spares).
- Also: a couch, low table, fridge and clock corner; lockers and a safe; a workbench with pegboard and a red tool chest; steel shelving, tyres and drums. Strip lights over every row.

## Twenty-sixth round (done)
- The save now keeps what you own: guns (and which hang on the wall), cars (and which one you drive), outfits.
- Gun wall: one spot for the pistol (left), one for the shotgun (right). Each shows only when you own that gun and it's hanging there. E takes it down fully loaded, or hangs it back up; F restocks ammo. You start with the pistol on the wall. The shotgun is now bought ($800). The weapon wheel says "on the gun wall" or "not owned".
- Locker room in the south-west corner (partition walls, lockers, bench, mirror). E at the lockers opens the outfit panel, with the camera swung round to face you. 6 outfits: 3 free, 3 sold on the computer.
- The safe that clipped into the lockers is gone.
- The map shows the whole street. Job pins are clickable: a pin (or the job in the list) opens it, with a Take the job button. Panels free the mouse to click; E, M or Esc closes them.
- Computer (a laptop on the planning table, on top of the map): the shop sells cars, the shotgun or pistol, and outfits.
- Cars: only cars you own are in the garage, each in its own bay. E beside a parked one swaps to it (you get in, the old one goes to its bay). Not allowed while the loot is in the other car's trunk. The car list is the one sedan model in 4 paints, plus 2 "Sport" versions with a tuned engine (more power and top speed).
- Bays are bigger (4.4 × 7 m) for bigger cars later.

## Twenty-seventh round (done)
- Hideout 7 m longer at the back (now 33 m), so there's more room past the bays for the back area.
- Lights: fluorescent fixtures on chains, one over every bay, plus over the lane, the back area, the workshop and the locker room. They're off while you're away, flicker on when you arrive, and go off 3 s after you leave. Driving in switches your headlights off. The bag counts as secured the moment the car carrying it enters (or you carry it in): the banner says BAG SECURED.
- Gun wall: a near-black pegboard in a wooden frame with about 630 hooks, and an LED strip over it. The wall copies of the guns have a slight sheen so they show up against it.
- The computer is now on its own desk against the south wall (two screens: shop and cameras, keyboard, office chair). The map table holds just the plans.
- Blackjack table where the couch and fridge were: green felt with printed markings, padded rail, chip tray, chips, cards, card shoe, five stools, a low hanging lamp.
- Locker room is its own room behind a door in the back wall. The door swings open as you walk up and has a hanger sign. Inside: 9 proper lockers (vents, number plates, handles; 2 open with clothes inside), a bench, a rail with your other outfits hanging on it, a mirror, a wall TV, a tiled floor.
- Workshop by the door: bench with a vise, bins, toolbox and work lamp; a dark pegboard of wrenches, hammers, screwdrivers and pliers; a two-piece red tool chest on casters; an air compressor; a floor jack; a creeper; tyres. The barrels are gone.
- Parked cars no longer sink into the floor: they now sit on the hideout's raised floor (it's 10 cm up). Sports have a rear spoiler, so they look different from the plain sedans.

## Twenty-eighth round (done)
- Gun board workshop: turned the centre of the gun wall cabinet into a gunsmithing bench with a green mat, padded cradle vise, magnetic parts tray, oil bottle, spare mags and shells, and a gooseneck work lamp.
- Workshop panel (`E` at the centre modifying zone, or `B` anywhere along the gun wall): inspect live stats and a preview diagram, take/hang guns, restock ammo, and buy/equip/unequip attachments saved in `heist.save` (`SAVE.mods` and `SAVE.eq`).
- Pistol attachments (real 3D parts on both the carried gun and gun-wall copy, plus gameplay effects): Suppressor (quiet audio and 12 m alarm range), Compensator (lower recoil), Micro Red Dot (cycles with the slide, tighter ADS spread and sight alignment), Tac Light & Laser (live red aiming dot and tighter hip-fire), Extended Mag (21-round mag + 126 spare), Match Trigger (faster fire rate and +6 damage).
- Shotgun attachments (real 3D parts + gameplay effects): Breacher Choke (tighter pellet spread and 45 m range), 12ga Suppressor (muffled blast and 16 m alarm range), Holo Sight (receiver rail + optic), Extended Tube + Saddle (8-shell tube + 56 spare and 4 visible side-saddle shells), Barrel Laser Pod (live red aiming dot and tighter hip-fire), Tuned Action & Pad (faster cycle and lower recoil).

## Twenty-ninth round (done)
- Gun board layout: removed the wooden brown border, doubled peg density (`0.075 m` spacing) for a tighter peg-to-space ratio, and divided the board into three labelled zones (`SMALL GUNS`, `MODIFYING`, `BIG GUNS`) with the active gun shown in the modifying slot while using the workshop.
- Blackjack table: rotated to face the garage entrance/exit (`+x`), scaled up (`r = 1.95 m`), removed the hanging overhead lamp, and made it playable (`E` to bet, Hit, Stand, Double Down; 3:2 blackjack payout, dealer stands on 17, synced with `SAVE.cash`).
- Computer desk: enlarged the desk, dual monitors, keyboard, mouse, and chair, and removed the white mug cylinder.
- Whiteboard: added a dry-erase whiteboard on the west wall between the locker room door and the gun board with a Stop & Fuel layout sketch and step-by-step heist notes.
- Locker room & TV: replaced the news broadcast with a `CH 4 NIGHTLINE` breaking news anchor graphic, emptied the two open lockers, removed the 3D outfits on the clothes rail, and changed the door's hanger sign to a locker icon.
- Car workshop by the door: swapped the red rolling tool chest to the north wall and the workbench + tool pegboard to the east wall (with bench items swapped), and removed the compressor, floor jack, creeper, and tyres from the floor.
- Hideout lights: moved all fluorescent fixtures (and the planning-table light) flush up onto the roof with no hanging chains/rods.

## Thirtieth round (done)
- Gun board rebuilt to your notes: three tall boards (SMALL GUNS, MODIFYING, BIG GUNS) up to 3.85 m, no dense pegs (painted holes, two hooks per slot), a dashed outline of the gun painted at every slot so it doesn't look empty, and your guns hang twice as big (pistol x2, shotgun x1.3) in the top-left slots. The modifying showcase has a lit frame and a mount. The other assistant's attachment workshop is kept as it was.
- Lights: only the fixtures over the bays (and the map table's lamp, the locker room's) are left; the lane, back-area and workshop ones are gone.
- New car: the armored van ($8,000, Vehicles tab). Dark, rounded, no roof rails or visor, no police markings. The rear door is grey with dark grooves and drops down into a ramp: walk up into the back. Inside: the gun rack on the driver's side (rack or take your pistol and shotgun; guns left on it go back on the wall when you take another car), steel shelves with the duffel on them, a ceiling light; two front seats, the steering wheel, the dashboard. It parks nose first so the ramp opens onto the lane, sits in its own bay when you're driving something else, and is heavier and slower to speed up than the sedan.
- No police near home: within about 60 m of the hideout nobody calls the cops.
- Blackjack stays switched off (`BLACKJACK_TABLE = false`), as the other assistant left it.

## Thirty-first round (done)
- Locker door sign: a clothes hanger (it was drawn as an airplane hangar).
- Gun boards: no painted gun outlines, no SMALL GUNS / BIG GUNS labels; MODIFYING keeps its label.
- The computer is a desktop with two apps: Shop (Vehicles, Weapons, Clothing) and Bank. "Desktop" goes back. The in-room monitor shows the desktop too.
- Equipment table where the blackjack table was (north wall): steel table with radios, ammo cans, a toolbox, a pegboard, a shelf of crates and its own light. The duffel goes on it: the bag's cash becomes the stash (saved), and the Bank app deposits the stash into your balance. Guns left in the bag go back on the gun wall. Take the bag off the table for the next job.
- Chat in the bottom left: Enter (or /) to type. `/cheat` opens the cheats panel: Infinite money (on/off; your real balance comes back when you switch it off).
- Police calls: a big pulsing red banner ("SOMEONE IS CALLING THE POLICE"), a red screen edge, a 911 marker over the caller (seen through walls, same size at any distance) and a beep every second.
- No sound when a spent casing hits the ground (the clinks sounded like coins).
- Pistol reload: the fresh mag comes from the belt, where the left hand is after flinging the empty.
- Gun workshop switched off for now ("coming soon"); F still restocks ammo at the gun wall.
- Panels (computer, locker, cheats) are amber on slate instead of green on black.
- A cabin light in every car (and the van's cab): on while you're in or next to the car.

## Thirty-second round (done)
- Computer UI redone to match the game's HUD: flat translucent black, square corners, thin borders, condensed type, one blue accent (no gradients, no rounded app tiles, no shadows). A desktop with Shop and Bank icons, the open app in a window with a close button, a taskbar with a clock.
- Shop: categories down the left, a catalogue list (picture, name, stats, price, Buy). Pictures sit on a grey backdrop so the black car shows.
- Bank: the stash, balance, duffel and jobs on the left, an activity list on the right (deposits and purchases, saved with the game).
- Locker, cheats and chat restyled the same way. The desk monitor shows the same flat desktop.
- Equipment area rebuilt: a dark mesh gear wall (plate carriers, rope, bolt cutters, crowbar, drill, flashlights, duct tape, an extension cord, gloves, radios on chargers) with its own light, a black road case in front for the duffel, a jerry can, ammo cans and a sledgehammer. The stash shows as a cash pile on the case that grows with the amount.

## Thirty-third round (done)
- Pistol reload: the mag sits in the left fist (base in the palm, top past the fingers) the whole time it's held, and turns square to the gun just before it goes in. The gun keeps its walk bob while reloading.
- A door in the west wall by the gear wall. E says "Coming soon."
- E opens and closes the locker room door. The gun board works from anywhere along it: take a gun or hang the one you're holding.
- Gear wall shows only what you own. New Equipment tab in the shop: a drill ($2,500) and spare duffels ($350, up to 3). Both hang on the gear wall.
- The road case opens with E: store guns in it (from your hands or straight off the board) and take them back out, put the duffel on it or take it. F still drops or takes the bag.
- In-game hints, prompts and subtitles shortened ("Home. Put bag on road case.").

## Thirty-fourth round (done)
- Inventory: E with nothing to use opens it. You on the left (the real character, head following the mouse), with holster, back and bag slots; the duffel on your back is a 4×3 grid. At the road case its 6×4 grid shows next to it.
- Drag things between slots and grids; double-click sends one across. Things stay where you put them. Cash dropped in the case goes in the stash (that finishes the job, like F at the case). A bag dropped in the case takes what's inside in with it.
- Duffels: no limit on buying. Wear a spare from the case, even while the car's bag is in the trunk, as long as that one's empty (the job's cash is in one bag at a time).
- Gear goes to the road case. The gear wall shows what's in it, without the pegs.

## Thirty-fifth round (done)
- Loading screen: flat black, big title, a TIP box that changes every few seconds, the step it's on and a percentage over a thin blue bar.
- Main menu: a panel on the left (title, bank / stash / jobs done, Play, Settings, Controls, a tip) over a slow camera circle round the gas station at night. The HUD hides behind it. Settings and Controls open as flat panels beside it; Controls is a sorted list.
- Gun board: guns hang close to the board and rest on two long pegs with up-turned tips, placed under each gun's underside (pistol: front of the frame and the trigger guard; shotgun: fore-end and stock). Empty slots get the same pegs.
- Gun workshop stays switched off (B says it's coming soon); nothing on screen points at it.

## Thirty-sixth round (done)
- Inventory character really looks at the mouse: the mouse's ray meets a plane in front of the face and the head (plus a bit of the chest) turns and tilts to that point, wherever the mouse is on screen.
- New drill model: motor body with vents, gear housing, torque ring, chuck and bit, angled grip with trigger, battery pack.
- Bank: deposit any amount of the stash (type it, or All), Enter deposits.
- Cars: one of each model (Sedan, Sedan Sport, Armored van). Pick the colour from 7 swatches before buying; owned cars can be resprayed free. Old colour-variant cars fold into their model (duplicates refunded).
- Clothing: only Classic and All black. Masks are their own shop tab and locker section, worn with any outfit: White and Smoke grey free, Bone, Red, Blue, Gold to buy. Removed outfits are refunded.
- Garage bays: the grey wheel stops are gone.

## Thirty-seventh round (done)
- Style guide written at the top of this file: match the computer / menu UI and the character models.
- Drill remade in Blender (models/drill_blend.py -> models/drill.glb) to sit with the duffel and the people: matte charcoal, soft rounded shapes, one muted olive band, a single smooth waisted grip. The code-built drill is only the fallback, in the same colours.
- Custom keybinds: Controls (main menu) lists the 14 rebindable actions; click one, press a key (Esc cancels). Taking a key another action uses swaps them. Saved with the settings; Reset to defaults. On-screen key hints (prompts, hints, panel footers) show your keys. Mouse buttons, 1-9, Tab, Enter, / and Esc stay fixed.

## Thirty-eighth round (done)
- Van remade in Blender (models/van_blend.py -> models/van.glb): one solid boxy body (side profile pushed across the width, with the cab, cargo room, door opening, windows and wheel arches cut out), crisp small chamfers instead of rounded blocks, muted grey. No mirrors (never on any vehicle). The inside (floor, liners, seats, rack, shelves) is still code.
- Rear door: fills its opening now (1.84 m, was 1.66 with a gap above), body-coloured outside with ribs and a handle, tread plate inside. Opens and shuts over 1.8 s, eased, landing as a ramp on the floor; latch, hinge groan and a heavy clang at the end.
- The van parks 0.75 m further out from the wall.
- Parked sedans no longer have a steering wheel floating outside them (it copied the van's wheel spot while you drove the van).
- Main menu panel narrower (300 px).

## Thirty-ninth round (done)
- Heist City is a free browser game now, live at https://guernica4u.github.io/Games/. Three.js and Rapier are hosted in lib/ (no CDN), and the loading screen says why if something fails.
- Walk and run rebuilt (Char.animate): the feet lead and two-bone IK places the legs. A foot lands heel first, stays put while the body passes over it, rolls off the toes and swings through. Average foot slip is under 5 cm/s at walk and sprint (the old run slid at about 4 m/s). Running has a real moment in the air, a high heel and knee, square elbows and a lean. Everyone uses it.
- Stepping sideways with a gun up or in first person: the hips turn toward the way you're going (player.turn) and the chest stays on the aim.
- Gun board: the pistol's rear peg sits in the corner behind the trigger guard (0.57 along the gun, was 0.42).

## Fortieth round (done)
- Third person with a gun out: the body faces the way you move, like unarmed, with the gun lowered along it. It turns to your view only while aiming and for 1.5 s after a shot. First person still always faces your view.
- Run toned down (the round before overstrode on a straight leg and kicked its heels up too far): the foot comes down nearly under the body on a bent knee, knee bend tops out at 1.7 rad (was 2.1), less hip drop, twist, lean and arm swing.

## Ideas I'm also considering (only if you say yes)
- Masks on and off, with civilians reacting differently when you're masked.
- A camera you can shoot to stay hidden.
- An ammo pickup in the car.
