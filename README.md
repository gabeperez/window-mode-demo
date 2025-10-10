# Window Mode Demo - 3D Portal

A simple demonstration of "window mode" - turning your screen into a portal to a 3D world using face tracking.

## What it does

This demo uses your webcam to track your face position and adjusts the 3D perspective in real-time, creating the illusion that you're looking through a window into a 3D space with floating geometric objects.

As you move your head left, right, up, down, or closer/farther from the screen, the 3D scene adjusts its perspective to match, creating a compelling window effect without any VR hardware.

## How it works

1. **Face Tracking**: Uses MediaPipe's FaceLandmarker to detect eye positions in real-time
2. **Distance Estimation**: Calculates your distance from the screen using interpupillary distance
3. **Off-Axis Projection**: Creates a custom projection matrix that simulates looking through a window
4. **3D Rendering**: Renders colorful geometric objects with Three.js

## Tech Stack

- Vanilla HTML/CSS/JavaScript (no frameworks!)
- Three.js for 3D rendering
- MediaPipe for face tracking
- All loaded from CDN - no build step required

## Running locally

Just open `index.html` in a modern web browser. You'll need to:
1. Allow camera access when prompted
2. Click "Start Experience"
3. Move your head around to see the effect!

## Credits

Inspired by True3D Labs' WindowMode project: https://github.com/True3DLabs/WindowMode

This is a simplified implementation using standard web technologies instead of their proprietary voxel rendering system.
