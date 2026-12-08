# Ashford Line — Roadmap

Art rule for everything below: new sprites are made **only for the current look**: Blend soldiers, Raider uniform, Hybrid guns, Hybrid vehicles, helmet D. Other lab themes are not updated.

Sizes: **S** = an hour or so · **M** = an evening · **L** = several sessions.

---

## Phase 1 — Fix what's broken right now ✅ done

Small, high-value fixes for things already seen in play.

| # | Item | What changes | Size |
|---|------|--------------|------|
| 1.1 | **Medevac flees fire** | A medevac that is hit, or shot at from beyond its 10-tile "hot" check, drives away instead of sitting still until it dies. Applies while waiting, staging and driving. | S |
| 1.2 | **Floor view with people on the roof** | When people are both inside and on the roof, show the top occupied *interior* floor and draw the roof people over it, instead of switching to the roof and hiding the people inside. | S |
| 1.3 | **Callouts that change behaviour** | Soldiers (especially downed ones who can't act) shout what they see, and their team acts on it:<br>• "Don't go in there — three of them inside!" marks the building. Squads ordered to clear it hold back unless they outnumber it, and their leader asks for mortars on it.<br>• "Sniper fire from that roof!" marks the area. Nearby soldiers in the open take cover from that direction, and squads route around it.<br>• "Tank coming down the road!" / "MG in the window!"<br>Each mark fades after about 40s unless someone refreshes it. Visible in the radio and on the FRONT LINES overlay. | M |
| 1.4 | **Sustained fire on groups** | • Machine gunners facing 3 or more enemies fire long bursts (12–25 rounds) with short pauses and keep going.<br>• Everyone switches to an exposed target instead of waiting on one who has ducked.<br>• Suppressing a group counts as doing the job, so they no longer fire a couple of rounds and stop. | S |
| 1.5 | **Close-range standoffs** | Two enemies within ~5 tiles no longer stare at each other for 15s.<br>• The "ducked behind cover" rule no longer applies point-blank.<br>• Hurt or stressed soldiers back off to better cover.<br>• Healthy ones shoot, throw a grenade, or (breachers) push in. | S |

| 1.6 | **Anti-tank "my rifle won't scratch it" bug** | Since AT range dropped to 22 tiles, an AT soldier who still has rockets but is too far away falls into the rifleman tank branch. Instead they should close to launcher range from cover, and only say the rifle line when actually out of rockets (and it's an SMG, not a rifle). | S |
| 1.7 | **Truck boarding loop at spawn** | Soldiers board, the truck "unloads" straight away, and they board again forever. Likely cause: the truck dumps everyone when its route fails to plan or when there's any enemy sighting within 11 tiles. Fixes:<br>• A failed route gets retried or the truck is skipped.<br>• The "hot" check ignores old sightings near spawn.<br>• Soldiers who were just unloaded don't re-board for a while. | S |
| 1.8 | **Stuck between buildings** | Detect soldiers who haven't moved or fought for ~30s while having somewhere to be. Nudge them out, re-plan their path, or give their squad a new order. | S |
| 1.9 | **Kestrel camping the house below Ashford Centre** | Find out why that one building keeps getting picked (probably the "clear a building near the point" choice, or player squads not being re-ordered). Make squads that have sat in one place for minutes without a fight move on. | S |
| 1.10 | **Replace panic with "running"** | Remove the freeze/cower panic. Soldiers only **run** (sprint to cover or away) when they're being shot at, or when someone dies brutally right in front of them. Stress still lowers aim, but never locks a soldier up. | M |
| 1.11 | **Quieter radio** | Cut routine chatter further: no "moving to", no repeated "contact", no motor pool. Keep only casualties near you, callouts (1.3), support arriving, and big events (points lost or taken, tanks, desperation). | S |
| 1.12 | **More snipers and gun trucks** | Snipers are only 8 of 88 special-slot weight, so they're rare. Give each side 1–2 guaranteed snipers, plus a chance in reinforcements. The gun truck is rarely affordable or chosen: raise its odds when the team is pushing a point. | S |

---

## Phase 1b — Holding points that feel alive ✅ done

A squad of 15 sitting on a point all game with nothing happening is the problem.

| # | Item | What changes | Size |
|---|------|--------------|------|
| 1b.1 | **Garrison jobs** | Soldiers holding a point split into:<br>• **Watch:** posted at windows, roofs or cover facing the likely attack direction.<br>• **Patrol:** a pair loops the edge of the sector and scouts the approaches.<br>• **Fortify:** engineers build sandbags and turrets (ties into 2.3); before engineers exist, soldiers drag rubble and wrecks for cover.<br>• **Rest/resupply:** a few sit back, heal up and restock. | M |
| 1b.2 | **Commanders use idle forces** | The AI commander notices a big idle garrison and sends part of it to attack (or to reinforce a point under pressure). It keeps only as many defenders as the threat calls for. No more 15 people standing on a point no one is attacking. | M |
| 1b.3 | **Planned attacks** | Before an attack:<br>• The commander picks a target and gathers 2–3 squads at a staging area out of sight.<br>• Optionally softens the target with mortars or smoke.<br>• All squads go at once, from different directions.<br>Defenders who see the gathering (scouts or patrols from 1b.1) radio a warning and get ready. | L |

---

## Phase 1c — UI and sound ✅ done

| # | Item | What changes | Size |
|---|------|--------------|------|
| 1c.1 | **Victory % in the top bar** | Each team's percentage toward victory goes next to its score bar at the top. The STATS panel drops the "race to victory" section. | S |
| 1c.2 | **STATS shows the whole shop** | For each team, list every support item they can buy, with its cost and whether it's affordable now:<br>• reinforcements and anti-tank squad<br>• supply drop and medevac<br>• mortars and airstrike<br>• tank and gun truck<br>Mark which one the commander is aiming for next. | S |
| 1c.3 | **Close-up sounds** | Only when zoomed in and the thing is on screen:<br>• tank engine rumble and track squeal<br>• truck engines<br>• footsteps (faster when sprinting)<br>• doors creaking or being kicked<br>• the medevac's engine<br>Volume follows the zoom, and it all fades out when you zoom away. | M |
| 1c.4 | **Distinct sniper shot** | The sniper rifle gets a heavy crack-and-echo sound you can pick out from across the map. | S |

---

## Phase 2 — Classes that play differently ✅ done

| # | Item | What changes | Size |
|---|------|--------------|------|
| 2.1 | **Engineer class** | • New role with a wrench and toolkit, and a distinct backpack silhouette.<br>• Repairs disabled vehicles quickly (riflemen still can, but slowly).<br>• Avoids fights and stays behind the line. | M |
| 2.2 | **Engineers drive every vehicle** | • Every truck, medevac, gun truck and tank has a hidden engineer at the wheel.<br>• If an empty truck is disabled, the driver pops out and either repairs it or runs.<br>• A wrecked vehicle can kill the driver.<br>• Losing engineers means vehicles stop getting fixed. | M |
| 2.3 | **Engineer building** | • A new "materials" resource, delivered with supply drops and carried by engineers.<br>• They build sandbag walls and other cover where their squad is holding.<br>• They also build a **stationary MG turret with its own sandbag ring**, which any nearby soldier can man.<br>• Built things can be destroyed. | L |
| 2.4 | **C4** | • Engineers and breachers each carry one charge.<br>• Uses: blow a wall open to make a new entrance, destroy a turret or disabled vehicle, or blow up a building floor (ties into 4.2). | M |
| 2.5 | **Breachers as flankers** | • **Default:** work alone toward an enemy-held building from an angle the enemy isn't watching. Flash, kick and clear, for a chance at a lucky squad wipe.<br>• **On request:** a squad leader can call a breacher to join a team and lead the stack into a building. | M |

---

## Phase 3 — Smarter command ✅ done

| # | Item | What changes | Size |
|---|------|--------------|------|
| 3.1 | **Squad leaders get smart** | • **Bounding:** half the squad moves while the other half covers.<br>• **Flanking:** if an enemy position holds, send a fireteam around it.<br>• **Requests:** call the breacher, the engineer, smoke or mortars.<br>• **Pull back:** retreat when the squad is outnumbered.<br>• **Commitment timer:** soldiers stop flip-flopping between "retreat" and "follow the order".<br>• Leaders read callouts (1.3) and the danger map when picking routes. | L |
| 3.2 | **Vision rework** | • A real field of view: sharp in front, blurry at the edges.<br>• Peripheral motion detection.<br>• Smoke, darkness, foliage and window blocking.<br>• Hearing gives a *direction and rough distance*, not an exact spot.<br>• "Last known position" memory that goes stale.<br>• Snipers on roofs see further. Soldiers inside see out of windows but can be hard to spot. | L |

---

## Phase 4 — Firepower and the world ✅ done

| # | Item | What changes | Size |
|---|------|--------------|------|
| 4.1 | **Airstrike rework** | • The jet makes a visible run along a line, with a strafing or bombing pattern that has a direction.<br>• "Danger close" warnings go out first, so your own soldiers clear the area.<br>• Craters left on the ground, and buildings it hits get damaged (4.2). | M |
| 4.2 | **Building destruction** | • Walls have HP. Tank shells, C4, airstrikes and rockets blow holes in them, which creates new doorways and sightlines.<br>• Enough damage collapses a floor or the roof.<br>• Rubble piles become cover.<br>• Destroyed buildings stay as ruins. | L |
| 4.3 | **Ashford Valley (bigger map)** ✅ | • 330×240 tiles (about 1.9× the area), now the default map. The classic map is still available from ⚙ settings; scenarios and the lab stay on classic.<br>• A wide river through the middle, wadeable on foot but only crossable by vehicles at the bridges, which have stone kerbs.<br>• A packed town centre: a paved square, mostly three-floor blocks with two-tile alleys, and one landmark (Grand Hotel, St. Brendan's School or Meridian Office Block).<br>• 7 points (new: F Millbrook, G Station Yard), 108 sectors, more forest and fewer lone buildings in the outskirts.<br>• 14 squads per side, 4 jeeps and 2 medevacs, a higher reinforcement cap, and a 4200 score to win.<br>• Performance: about 1.7ms simulation per tick with 220 soldiers; 5–7ms to draw the whole map zoomed out. No chunked AI was needed. | L |

---

## ~~Phase 5 — Playing a part~~ (dropped)

Box select and direct control were dropped at the user's request.

---

## Surprise features ✅ done

Two extras that fit the game. They stay unannounced until they're built. Hints:

- 🎁 **Surprise #1 — Smoke grenades:** they block line of sight. Soldiers smoke a downed friend before rescuing them, squads smoke their fall-backs, and anyone caught in the open smokes their own escape.
- 🎁 **Surprise #2 — Follow cam:** select a soldier and press F to ride along with them. If they die, the camera holds on the body, then cuts to their killer.

---

## Phase 6 — Building ✅ done

Soldiers build things in the field, each class with its own kit:

| Who | Can build |
|-----|-----------|
| **Everyone** | Sandbag walls and barbed wire |
| **Engineers** | MG turrets, plus repairs to *anything* built (sandbags, wire, tents, turrets) and to vehicles. Sometimes a reinforcement roll brings a specialist engineer. |
| **Snipers** | Foxholes, and camouflage netting that hides them |
| **Medics** | **Medic tents** that heal anyone inside to full HP. Small medic outposts can grow around them. |

- The **medevac** takes casualties to the nearest friendly medic tent when it's convenient, instead of treating them in the back.
- Built things can be destroyed by explosions, tank shells and C4.

---

## What's next

The order is up to you. Remaining options:

- **Tuning round**:
  - tanks hold back and shell from range instead of driving into crowds
  - fewer medics
  - cheaper or more frequent airstrikes
  - calmer "running"
  - more careful solo breachers
- **Watch-and-fix session**: you play and report what looks wrong. Most of Phases 2–4 has only been simulated, not watched.
- **Performance check** ✅ done (vehicle push loop and first-aid list sped up).
- **Sound check**: engines, footsteps, shotgun pump and sniper shot.
- **Watch the valley**: play a full game on the new map and report anything odd (routes over the bridges, the town centre fights, game length).
