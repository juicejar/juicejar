# How JuiceJar is designed

JuiceJar is a free library of effects that make browser games feel good to play: shakes, freezes, explosions, coins. It is for people who build games with AI tools and for developers who want better feedback without learning animation.

## What it has to do

- Anyone can play with an effect on the website, change it, then copy it or hand it to their AI.
- Adding it to a game takes three lines, in a Canvas 2D or a Three.js game.
- Anyone can add a new effect by adding **one small file**.

## The main idea

An effect never draws. It only answers one question: *what does this look like after `t` milliseconds?* It returns plain numbers (move the camera this much, draw a circle here) and an adapter draws them.

```
effect file  ->  core.js  ->  canvas.js or three.js  ->  your game
(numbers)       (adds up      (draws)
                everything)
```

That one rule gives us most of what we want:

- One file works in 2D and 3D.
- The same effect with the same seed always looks the same, so it can be tested.
- It looks the same at 30 fps and 144 fps.
- An effect that only returns numbers can break very little in someone's game. A person still reads every new one, because the test cannot find every trick.

## Approaches we looked at

| Way of building it | Good | Bad |
|---|---|---|
| Every effect draws itself | Simple to start | Each one would need a 2D and a 3D version |
| Instructions for AI only, no code | Tiny | Results change every time, nothing to test |
| **Effects return numbers, adapters draw** (picked) | One file, both engines, testable | Slightly more work in the core |

## Rules that do not change

- No dependencies. The library, the tests and the build run on plain Node 22 or newer.
- An effect file imports only `../core.js` and never touches the page, the network or storage.
- People who ask their device for less motion get a calm version automatically.
- At most three full-screen flashes per second, because faster flashing can trigger seizures.
- The library stays MIT and free. A free effect stays free forever, and we never move one into something paid. Later, makers may sell new effects of their own.

## Not in version 1

Sounds, Phaser and other engines, an npm command to add effects, paid packs.
