# Vulcan strike readiness

Audit of working-branch game code, November 29, 2026. Reproduced two independent ways a strike can wait for minutes with enough goods shown across the colony. Which occurred in a particular match requires its save.

## Real dispatch stall on a long Fuel run

A standard bomb loaded on a fully fueled plane still needs three units of Fuel at its Airfield to launch. Airfields request Fuel as a standing supply order. For sources at least 12 tiles away (horizontal plus vertical distance), the dispatcher holds back ordinary Haulers on a supply run if a Freight Truck serves that network and the destination already holds or expects any of that good. This rule applies to liquids even though the truck cannot carry Fuel. With no accessible Tanker, one unit sitting at the Airfield can therefore block the remaining two. The code already permits Haulers to move one Fuel per trip when no eligible Tanker serves the route. See js/defs.js:310 and js/sim.js:2143–2165, 2699–2711, 13003, 18796–18815.

Headless fixed-step simulation, Standard seed 25, human-controlled colonies, parked full-tank Vulcan, accepted order against a stationary enemy building. Connected Airfield exactly 12 tiles from the supply base. The Airfield started with six Ammo, the base with 80 Fuel. For these fleet comparisons the fixture removed starting trucks, Road Trains and Tankers, retained Haulers, and added the indicated vehicles. Times measure simulation seconds to the start of takeoff.

| Airfield Fuel at order | Vehicles available on route | Result |
|---:|---|---|
| 1 | Haulers | Took off at 9.10 s |
| 1 | Haulers and Freight Truck | Still waiting at 180.03 s, with 1 local Fuel, 80 at base and none incoming |
| 1 | Haulers, Freight Truck and Tanker | Took off at 11.17 s |
| 0 | Haulers and Freight Truck | One Fuel arrived, then deliveries stopped. Still waiting at 180.03 s |

## Ammo can be in storage and unavailable to aircraft

The Command Base holds back ten Ammo for its garrison in Versus. Airfield restocking draws from the surplus. In a separate short, road-connected fixture with 12 Fuel at the Airfield, an empty Airfield and ten Ammo at the Command Base waited the entire 180.03-second observation. With 16 Ammo at the base, six were available and the plane launched at 6.33 seconds. This reserve follows the existing garrison rule. See js/defs.js:1459 and js/sim.js:322–325, 358–370, 2540, 18784–18793.

## Loading time and what the interface shows

With six local Ammo and twelve local Fuel, the control launched on the next tick (0.03 s). Imposing a fresh post-sortie cooldown on the same fixture gave 25.00 s. The bomber tests unreserved local stock. A normal strike needs six Ammo and three Fuel plus any tank top-up required for the round trip. Napalm uses six Fuel plus the tank top-up and skips Ammo. There is no further multi-minute loading animation or timer in the launch path. See js/defs.js:588, 624, 633 and js/sim.js:18669–18676, 18776–18819.

The general strike picker chooses the first eligible parked, rearmed bomber in range without comparing supplies at its home Airfield. The same aircraft can read “ready on the ground” before the order and “waiting for 6 Ammo at its Airfield” immediately afterward. With multiple Airfields this can strand an order at the less prepared base. This finding comes from the selector and status code, separately from the freight replays. See js/ui.js:4947, 5148–5149, 9407, 9859.

## Recommended fixes

1. Apply the long-route wait-for-truck rule only to goods a Freight Truck can carry. Exercise all four Fuel cases above, preserving Tanker preference and the existing behavior for solid goods.
2. For automatic bomber selection, prefer an eligible plane that can launch from unreserved local stock. If none can, show what is missing and how much is already incoming. Keep explicit orders to individual bombers available.

In the current game, a Tanker on the connected road network resolves the reproduced Fuel stall. For an Ammo wait, inspect the bomber's own Airfield and check for six deliverable Ammo beyond the source's reserve. These were controlled reproductions, with no change to game behavior.
