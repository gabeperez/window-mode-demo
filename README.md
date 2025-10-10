# Window Mode Demo

A simple demonstration of "window mode" - turning your screen into a portal to a 3D world using face tracking.

## What is this?

This demo uses your webcam to track your face position, then adjusts the 3D perspective in real-time. As you move your head around, you can "look into" the 3D scene from different angles, creating the illusion that the objects are really behind your screen.

## How it works

1. **Face Tracking**: Uses MediaPipe FaceLandmarker to detect your face and estimate its 3D position
2. **Distance Estimation**: Calculates how far you are from the screen based on the apparent size of your eyes
3. **Off-Axis Projection**: Applies a custom projection matrix to render the scene from your eye's perspective
4. **3D Rendering**: Three.js renders colorful geometric objects that you can look around

## Features

- Real-time face tracking
- Smooth camera movements
- 15 floating geometric objects with random colors and rotations
- Dynamic lighting
- Works entirely in the browser - no server needed!

## Usage

Simply open `index.html` in a modern web browser. Allow webcam access when prompted, then move your head around to explore the 3D space!

## Tech Stack

- Three.js for 3D rendering
- MediaPipe for face detection
- Vanilla JavaScript
- No build tools required!

## Inspired by

True3D Labs' WindowMode project: https://github.com/True3DLabs/WindowMode

## License

MIT
