# Containers: a design note (draft for the owner, Nov 28 2026)

Status: **approved (Nov 28 2026); phase 1's core built (Dec 3 2026).** What was built, and where it differs from this
note (loading was instant before, so the owner chose a small loose handling time everywhere and a much faster crane
than the 4 s below; the Command Base takes a yard too), is in IDEAS.md, "Containers, phase 1: the core", and README.md,
"Containers, phase 1".

## The aim

Today every vehicle loads and unloads loose goods, and each mode (road, rail, sea, air) works on its own. Containers
would let one standard box ride across modes, so **hubs where modes meet become worth designing**: where the Port goes,
where rail meets road, how big a yard you need. The game should get deeper, not fiddlier.

**The one rule:** the player decides *where* (which buildings get a yard, how many cranes). The game does *everything
after*: packing, routing, transfers. No box is ever steered by hand.

## The box

- One **container holds 8 goods of one kind** (8 Ore, 8 Alloy...). One kind per box keeps it readable and lets the
  existing per-good supply logic carry on unchanged.
- Crude and Fuel stay in Tankers, Tanker Ships and pipelines (liquids are their own system already).
- A box is packed at a yard from that yard's stock and unpacked at its destination yard into storage.

8 is chosen because it fits today's vehicles exactly, so no vehicle's capacity has to change:

| Vehicle | Carries today | In boxes |
|---|---|---|
| Hauler | 2 loose | none: Haulers stay loose, for short local trips |
| Freight Truck | 8 | 1 box |
| Road Train | 30 | 4 boxes (32: a small bump) |
| Freight Train | 56 | 7 boxes |
| Container Ship | 40 | 5 boxes |
| Cargo Plane | 8 | 1 box |
| Airship | 24 | 3 boxes |
| Maglev pod, Mass Driver canister | as now | unchanged at first (their own systems; could join later) |

Vehicles can still carry loose goods where there's no yard, exactly as today. Containers are an upgrade path, not a
requirement.

## Yards and cranes

- A **Container Yard** is an add-on to a Rail Station, Port, Airfield or Depot (an upgrade on its panel, for a price),
  not a new building to place. It gets **1 gantry crane**, and can be upgraded to 2 or 3.
- **A crane moves one box in a few seconds** (say 4 s), against today's goods-by-goods loading. That speed is the
  reward: a train of 7 boxes turns round far faster at a yard with cranes.
- A yard holds a stack of boxes waiting (say 12 per crane). When the stack is full, vehicles wait: that is the visible
  sign the hub needs another crane or a second yard.

## Routing (all automatic)

- When a supply need is served from far away, the game packs boxes at the source yard and gives each box a
  **destination yard**. The box then hops by whatever links the two: truck to the station, train to the port, ship to
  the island, truck to the store. The cheapest chain is chosen the same way routes are chosen now.
- Return trips, mixed loads and station auto-supply keep working: a train simply carries boxes for several
  destinations, as it now carries mixed goods.
- If a link breaks (a bridge bombed, a port lost), boxes wait at the last yard and re-route when they can.

## What the player decides

1. **Where yards go.** A yard where road meets rail, or rail meets sea, is what makes a chain work.
2. **How many cranes.** The cost of more cranes against the time vehicles spend waiting.
3. **Defending hubs.** A yard full of stacked boxes is a juicy target: raids and bombers there hurt (boxes hit drop
   as crates, as canisters do now).

Nothing else. No per-box orders, no container types to manage.

## What the player sees

- Boxes in each good's colour on trucks, flatcars, ship decks and in the yard stacks; the crane swinging boxes on and
  off; a yard's panel showing its stack, its throughput a minute and its waiting vehicles.
- Goods flow (Shift+T) shows box traffic like goods traffic, and a red mark on a yard that is holding vehicles up.

## The rival AI

Builds a yard at its main station and its port once it has both, and adds a crane when vehicles queue there. Nothing
cleverer is needed for it to keep up.

## Cost and risk

- **Building it is the big part:** it touches all the automatic supply code (Depots, station supply, mixed loads,
  return trips, air supply), and must stay deterministic for multiplayer. Expect a full balance pass and AI sweep
  afterwards, like the logistics work in the summer.
- **The risk to the game's feel is low**, because without yards everything works as today; containers only speed up
  the colonies that invest in them.

## Suggested phases

1. **Road and rail first:** yards at Rail Stations and Depots; trucks, Road Trains and Freight Trains carry boxes.
   This is where most long-distance goods move, so it shows whether the idea is fun.
2. **Sea and air:** Ports and Airfields get yards; Container Ships, Cargo Planes and Airships carry boxes.
3. **Polish:** crane upgrades, yard raids, Goods flow box traffic, a mission chapter teaching it.

## Questions for the owner

1. **Box size 8?** It fits every vehicle without changing its capacity. Bigger boxes (16) would mean fewer, chunkier
   transfers but trucks couldn't carry one.
2. **One good per box,** or mixed boxes? One good is simpler to read and to build; mixed packs fuller.
3. **Yard as an add-on** to existing buildings (proposed), or a separate Container Yard building you place?
4. **How strong is the reward?** Crane loading at about 4 s a box makes a yard roughly 2 to 3 times faster to turn a
   train round. Too strong makes yards mandatory; too weak makes them pointless.
5. **Should Haulers ever carry boxes** (they'd need to be bigger), or stay the loose-goods robots?
6. **Phase 1 only,** then judge, or plan all three?
