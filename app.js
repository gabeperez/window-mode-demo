import { FaceLandmarker, FilesetResolver } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0';

// Configuration
const CONFIG = {
    screenWidth: window.innerWidth,
    screenHeight: window.innerHeight,
    // Approximate webcam FOV in degrees (most webcams are around 60-80 degrees)
    webcamFOV: 70,
    // Average interpupillary distance in meters (about 63mm)
    averageIPD: 0.063,
    // Smoothing factor for face position (0-1, higher = smoother but more lag)
    smoothing: 0.7
};

// Global state
let scene, camera, renderer;
let faceLandmarker;
let video, faceCanvas, faceCanvasCtx;
let isTracking = false;
let lastFacePosition = null;
let smoothedFacePosition = { x: 0, y: 0, z: 0.5 };

// Initialize Three.js scene
function initThreeJS() {
    const canvas = document.getElementById('webglCanvas');
    
    // Create scene
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000428);
    
    // Create camera with standard perspective (we'll modify projection matrix later)
    camera = new THREE.PerspectiveCamera(
        45,
        CONFIG.screenWidth / CONFIG.screenHeight,
        0.1,
        1000
    );
    camera.position.z = 0;
    
    // Create renderer
    renderer = new THREE.WebGLRenderer({ 
        canvas: canvas,
        antialias: true 
    });
    renderer.setSize(CONFIG.screenWidth, CONFIG.screenHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    
    // Add lights
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);
    
    const pointLight1 = new THREE.PointLight(0x00ffff, 1, 100);
    pointLight1.position.set(5, 5, 5);
    scene.add(pointLight1);
    
    const pointLight2 = new THREE.PointLight(0xff00ff, 1, 100);
    pointLight2.position.set(-5, -5, 5);
    scene.add(pointLight2);
    
    // Create floating geometric objects
    createFloatingObjects();
    
    // Handle window resize
    window.addEventListener('resize', onWindowResize);
}

// Create floating 3D objects
function createFloatingObjects() {
    const geometries = [
        new THREE.BoxGeometry(0.5, 0.5, 0.5),
        new THREE.SphereGeometry(0.3, 32, 32),
        new THREE.ConeGeometry(0.3, 0.6, 32),
        new THREE.TorusGeometry(0.3, 0.1, 16, 100),
        new THREE.OctahedronGeometry(0.4),
        new THREE.TetrahedronGeometry(0.4)
    ];
    
    const colors = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa8e6cf, 0xff8b94, 0xc7ceea];
    
    // Create multiple objects in 3D space
    for (let i = 0; i < 12; i++) {
        const geometry = geometries[i % geometries.length];
        const material = new THREE.MeshPhongMaterial({
            color: colors[i % colors.length],
            shininess: 100,
            transparent: true,
            opacity: 0.9
        });
        
        const mesh = new THREE.Mesh(geometry, material);
        
        // Position objects in a 3D grid
        const angle = (i / 12) * Math.PI * 2;
        const radius = 2 + Math.random() * 1;
        mesh.position.x = Math.cos(angle) * radius;
        mesh.position.y = (Math.random() - 0.5) * 3;
        mesh.position.z = Math.sin(angle) * radius;
        
        // Random rotation
        mesh.rotation.x = Math.random() * Math.PI;
        mesh.rotation.y = Math.random() * Math.PI;
        
        // Store animation properties
        mesh.userData = {
            rotationSpeed: {
                x: (Math.random() - 0.5) * 0.02,
                y: (Math.random() - 0.5) * 0.02,
                z: (Math.random() - 0.5) * 0.02
            },
            floatSpeed: Math.random() * 0.001 + 0.0005,
            floatOffset: Math.random() * Math.PI * 2
        };
        
        scene.add(mesh);
    }
    
    // Add a central glowing sphere
    const centralGeometry = new THREE.SphereGeometry(0.5, 32, 32);
    const centralMaterial = new THREE.MeshPhongMaterial({
        color: 0xffffff,
        emissive: 0x4444ff,
        shininess: 100
    });
    const centralSphere = new THREE.Mesh(centralGeometry, centralMaterial);
    centralSphere.position.set(0, 0, 0);
    scene.add(centralSphere);
}

// Initialize MediaPipe Face Landmarker
async function initFaceLandmarker() {
    const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm'
    );
    
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
            delegate: 'GPU'
        },
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        runningMode: 'VIDEO',
        numFaces: 1
    });
    
    updateStatus('Face tracking initialized');
}

// Initialize webcam
async function initWebcam() {
    video = document.getElementById('webcam');
    faceCanvas = document.getElementById('faceCanvas');
    faceCanvasCtx = faceCanvas.getContext('2d');
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        });
        
        video.srcObject = stream;
        await video.play();
        
        // Set canvas size to match video
        faceCanvas.width = video.videoWidth;
        faceCanvas.height = video.videoHeight;
        
        updateStatus('Webcam initialized');
        return true;
    } catch (error) {
        console.error('Error accessing webcam:', error);
        updateStatus('Error: Cannot access webcam');
        return false;
    }
}

// Calculate face position from landmarks
function calculateFacePosition(landmarks) {
    if (!landmarks || landmarks.length === 0) return null;
    
    // Get eye landmarks (MediaPipe provides specific indices for eyes)
    // Left eye: 33, 133, Right eye: 362, 263
    const leftEye = landmarks[0][33];
    const rightEye = landmarks[0][362];
    
    // Calculate center point between eyes
    const faceX = (leftEye.x + rightEye.x) / 2;
    const faceY = (leftEye.y + rightEye.y) / 2;
    
    // Calculate interpupillary distance in pixels
    const eyeDx = (rightEye.x - leftEye.x) * video.videoWidth;
    const eyeDy = (rightEye.y - leftEye.y) * video.videoHeight;
    const ipdPixels = Math.sqrt(eyeDx * eyeDx + eyeDy * eyeDy);
    
    // Estimate distance from camera using similar triangles
    // This is a simplified estimation
    const focalLength = video.videoWidth / (2 * Math.tan(CONFIG.webcamFOV * Math.PI / 360));
    const estimatedDistance = (CONFIG.averageIPD * focalLength) / ipdPixels;
    
    // Convert to normalized coordinates (0,0 at center of screen)
    // X: -0.5 to 0.5 (left to right)
    // Y: -0.5 to 0.5 (top to bottom)
    // Z: distance in meters
    return {
        x: (faceX - 0.5),
        y: (0.5 - faceY), // Invert Y axis
        z: Math.max(0.3, Math.min(2.0, estimatedDistance)) // Clamp distance
    };
}

// Smooth face position to reduce jitter
function smoothFacePosition(newPosition) {
    if (!lastFacePosition) {
        lastFacePosition = newPosition;
        smoothedFacePosition = newPosition;
        return newPosition;
    }
    
    smoothedFacePosition.x = smoothedFacePosition.x * CONFIG.smoothing + newPosition.x * (1 - CONFIG.smoothing);
    smoothedFacePosition.y = smoothedFacePosition.y * CONFIG.smoothing + newPosition.y * (1 - CONFIG.smoothing);
    smoothedFacePosition.z = smoothedFacePosition.z * CONFIG.smoothing + newPosition.z * (1 - CONFIG.smoothing);
    
    lastFacePosition = newPosition;
    return smoothedFacePosition;
}

// Create off-axis projection matrix for window mode effect
function createOffAxisProjection(facePos) {
    const near = 0.1;
    const far = 1000;
    
    // Screen dimensions in meters (assuming average screen size)
    const screenWidthMeters = 0.5;
    const screenHeightMeters = screenWidthMeters * (CONFIG.screenHeight / CONFIG.screenWidth);
    
    // Calculate frustum based on face position
    const eyeX = facePos.x * screenWidthMeters;
    const eyeY = facePos.y * screenHeightMeters;
    const eyeZ = facePos.z;
    
    // Calculate frustum bounds
    const left = (-screenWidthMeters / 2 - eyeX) * near / eyeZ;
    const right = (screenWidthMeters / 2 - eyeX) * near / eyeZ;
    const bottom = (-screenHeightMeters / 2 - eyeY) * near / eyeZ;
    const top = (screenHeightMeters / 2 - eyeY) * near / eyeZ;
    
    // Create projection matrix
    const projMatrix = new THREE.Matrix4();
    projMatrix.makePerspective(left, right, top, bottom, near, far);
    
    return projMatrix;
}

// Process video frame for face tracking
async function processVideoFrame() {
    if (!isTracking || !video || !faceLandmarker) return;
    
    const startTimeMs = performance.now();
    const results = faceLandmarker.detectForVideo(video, startTimeMs);
    
    // Draw face landmarks for debugging
    faceCanvasCtx.clearRect(0, 0, faceCanvas.width, faceCanvas.height);
    
    if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        // Calculate face position
        const facePos = calculateFacePosition(results.faceLandmarks);
        
        if (facePos) {
            // Smooth the position
            const smoothedPos = smoothFacePosition(facePos);
            
            // Update camera with off-axis projection
            camera.projectionMatrix = createOffAxisProjection(smoothedPos);
            camera.position.set(smoothedPos.x * 5, smoothedPos.y * 5, smoothedPos.z * 5);
            camera.lookAt(0, 0, 0);
            
            updateStatus(`Tracking: X:${smoothedPos.x.toFixed(2)} Y:${smoothedPos.y.toFixed(2)} Z:${smoothedPos.z.toFixed(2)}m`);
        }
        
        // Draw landmarks for debugging
        results.faceLandmarks[0].forEach((landmark, i) => {
            const x = landmark.x * faceCanvas.width;
            const y = landmark.y * faceCanvas.height;
            
            // Highlight eyes
            if (i === 33 || i === 362) {
                faceCanvasCtx.fillStyle = '#00ff00';
                faceCanvasCtx.fillRect(x - 3, y - 3, 6, 6);
            } else {
                faceCanvasCtx.fillStyle = '#ff0000';
                faceCanvasCtx.fillRect(x - 1, y - 1, 2, 2);
            }
        });
    }
}

// Animation loop
function animate() {
    requestAnimationFrame(animate);
    
    // Animate floating objects
    scene.children.forEach(child => {
        if (child.isMesh && child.userData.rotationSpeed) {
            child.rotation.x += child.userData.rotationSpeed.x;
            child.rotation.y += child.userData.rotationSpeed.y;
            child.rotation.z += child.userData.rotationSpeed.z;
            
            // Add floating motion
            child.position.y += Math.sin(Date.now() * child.userData.floatSpeed + child.userData.floatOffset) * 0.001;
        }
    });
    
    // Process face tracking
    processVideoFrame();
    
    // Render scene
    renderer.render(scene, camera);
}

// Handle window resize
function onWindowResize() {
    CONFIG.screenWidth = window.innerWidth;
    CONFIG.screenHeight = window.innerHeight;
    
    camera.aspect = CONFIG.screenWidth / CONFIG.screenHeight;
    camera.updateProjectionMatrix();
    
    renderer.setSize(CONFIG.screenWidth, CONFIG.screenHeight);
}

// Update status message
function updateStatus(message) {
    document.getElementById('status').textContent = message;
}

// Start the experience
async function start() {
    const instructionsDiv = document.getElementById('instructions');
    const startButton = document.getElementById('startButton');
    
    startButton.disabled = true;
    startButton.textContent = 'Initializing...';
    
    // Initialize everything
    updateStatus('Initializing 3D scene...');
    initThreeJS();
    
    updateStatus('Loading face tracking...');
    await initFaceLandmarker();
    
    updateStatus('Starting webcam...');
    const webcamOk = await initWebcam();
    
    if (!webcamOk) {
        startButton.textContent = 'Webcam Error - Reload to try again';
        return;
    }
    
    // Show webcam feed for debugging
    video.style.display = 'block';
    faceCanvas.style.display = 'block';
    
    // Hide instructions
    instructionsDiv.classList.add('hidden');
    
    // Start tracking and animation
    isTracking = true;
    animate();
    
    updateStatus('Ready! Move your head to look around');
}

// Initialize on load
document.addEventListener('DOMContentLoaded', () => {
    const startButton = document.getElementById('startButton');
    startButton.addEventListener('click', start);
});
