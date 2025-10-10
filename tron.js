import { FaceLandmarker, FilesetResolver } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0";

const CONFIG = {
    screenWidth: window.innerWidth,
    screenHeight: window.innerHeight,
    webcamFOV: 70,
    averageIPD: 0.063,
    smoothing: 0.7
};

let scene, camera, renderer;
let faceLandmarker;
let video, faceCanvas, faceCanvasCtx;
let isTracking = false;
let lastFacePosition = null;
let smoothedFacePosition = { x: 0, y: 0, z: 0.5 };

function initThreeJS() {
    const canvas = document.getElementById("webglCanvas");
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000033);
    scene.fog = new THREE.FogExp2(0x000033, 0.015);
    
    camera = new THREE.PerspectiveCamera(
        45,
        CONFIG.screenWidth / CONFIG.screenHeight,
        0.1,
        1000
    );
    camera.position.z = 0;
    
    renderer = new THREE.WebGLRenderer({ 
        canvas: canvas,
        antialias: true 
    });
    renderer.setSize(CONFIG.screenWidth, CONFIG.screenHeight);
    renderer.setPixelRatio(window.devicePixelRatio);
    
    const ambientLight = new THREE.AmbientLight(0x0066ff, 0.3);
    scene.add(ambientLight);
    
    const neonLight1 = new THREE.PointLight(0x00ffff, 2, 50);
    neonLight1.position.set(-5, 5, 5);
    scene.add(neonLight1);
    
    const neonLight2 = new THREE.PointLight(0xff00ff, 2, 50);
    neonLight2.position.set(5, 5, 5);
    scene.add(neonLight2);
    
    createTronScene();
    
    window.addEventListener("resize", onWindowResize);
}

function createTronScene() {
    const gridSize = 50;
    const gridDivisions = 50;
    const gridHelper = new THREE.GridHelper(gridSize, gridDivisions, 0x00ffff, 0x0066ff);
    gridHelper.position.y = -3;
    gridHelper.position.z = 10;
    scene.add(gridHelper);
    
    const mountainCount = 5;
    for (let i = 0; i < mountainCount; i++) {
        const geometry = new THREE.ConeGeometry(
            2 + Math.random() * 2,
            4 + Math.random() * 3,
            8,
            1
        );
        
        const wireframeMaterial = new THREE.MeshBasicMaterial({
            color: 0xff00ff,
            wireframe: true,
            transparent: true,
            opacity: 0.6
        });
        
        const mountain = new THREE.Mesh(geometry, wireframeMaterial);
        mountain.position.x = (i - mountainCount / 2) * 6;
        mountain.position.y = -1;
        mountain.position.z = 15 + Math.random() * 5;
        mountain.rotation.y = Math.random() * 0.5;
        
        scene.add(mountain);
    }
    
    for (let i = 0; i < 12; i++) {
        const size = 0.5 + Math.random() * 0.5;
        const geometry = new THREE.BoxGeometry(size, size, size);
        
        const edgesMaterial = new THREE.LineBasicMaterial({
            color: i % 2 === 0 ? 0x00ffff : 0xff00ff
        });
        
        const cube = new THREE.LineSegments(
            new THREE.EdgesGeometry(geometry),
            edgesMaterial
        );
        
        const angle = (i / 12) * Math.PI * 2;
        const radius = 3 + Math.random() * 2;
        cube.position.x = Math.cos(angle) * radius;
        cube.position.y = (Math.random() - 0.5) * 3;
        cube.position.z = Math.sin(angle) * radius + 6;
        
        cube.rotation.set(
            Math.random() * Math.PI,
            Math.random() * Math.PI,
            Math.random() * Math.PI
        );
        
        cube.userData = {
            rotationSpeed: {
                x: (Math.random() - 0.5) * 0.02,
                y: (Math.random() - 0.5) * 0.02,
                z: (Math.random() - 0.5) * 0.02
            },
            floatSpeed: Math.random() * 0.001 + 0.0005,
            floatOffset: Math.random() * Math.PI * 2
        };
        
        scene.add(cube);
    }
    
    for (let i = 0; i < 8; i++) {
        const geometry = new THREE.SphereGeometry(0.3, 16, 16);
        const material = new THREE.MeshBasicMaterial({
            color: i % 2 === 0 ? 0x00ffff : 0xff00ff,
            transparent: true,
            opacity: 0.8
        });
        
        const orb = new THREE.Mesh(geometry, material);
        
        const angle = (i / 8) * Math.PI * 2;
        const radius = 4;
        orb.position.x = Math.cos(angle) * radius;
        orb.position.y = Math.sin(angle * 2) * 2;
        orb.position.z = 5 + Math.random() * 3;
        
        const orbLight = new THREE.PointLight(
            i % 2 === 0 ? 0x00ffff : 0xff00ff,
            1,
            5
        );
        orbLight.position.copy(orb.position);
        scene.add(orbLight);
        
        orb.userData = {
            originalY: orb.position.y,
            floatSpeed: 0.001 + Math.random() * 0.001,
            floatOffset: Math.random() * Math.PI * 2,
            light: orbLight
        };
        
        scene.add(orb);
    }
}

async function initFaceLandmarker() {
    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
    );
    
    faceLandmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
            delegate: "GPU"
        },
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
        runningMode: "VIDEO",
        numFaces: 1
    });
    
    updateStatus("Face tracking initialized");
}

async function initWebcam() {
    video = document.getElementById("webcam");
    faceCanvas = document.getElementById("faceCanvas");
    faceCanvasCtx = faceCanvas.getContext("2d");
    
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 }
            }
        });
        
        video.srcObject = stream;
        await video.play();
        
        faceCanvas.width = video.videoWidth;
        faceCanvas.height = video.videoHeight;
        
        updateStatus("Webcam initialized");
        return true;
    } catch (error) {
        console.error("Error accessing webcam:", error);
        updateStatus("Error: Cannot access webcam");
        return false;
    }
}

function calculateFacePosition(landmarks) {
    if (!landmarks || landmarks.length === 0) return null;
    
    const leftEye = landmarks[0][33];
    const rightEye = landmarks[0][362];
    
    const faceX = (leftEye.x + rightEye.x) / 2;
    const faceY = (leftEye.y + rightEye.y) / 2;
    
    const eyeDx = (rightEye.x - leftEye.x) * video.videoWidth;
    const eyeDy = (rightEye.y - leftEye.y) * video.videoHeight;
    const ipdPixels = Math.sqrt(eyeDx * eyeDx + eyeDy * eyeDy);
    
    const focalLength = video.videoWidth / (2 * Math.tan(CONFIG.webcamFOV * Math.PI / 360));
    const estimatedDistance = (CONFIG.averageIPD * focalLength) / ipdPixels;
    
    return {
        x: (faceX - 0.5),
        y: (0.5 - faceY),
        z: Math.max(0.3, Math.min(2.0, estimatedDistance))
    };
}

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

function createOffAxisProjection(facePos) {
    const near = 0.1;
    const far = 1000;
    
    const screenWidthMeters = 0.5;
    const screenHeightMeters = screenWidthMeters * (CONFIG.screenHeight / CONFIG.screenWidth);
    
    const eyeX = facePos.x * screenWidthMeters * 2;
    const eyeY = facePos.y * screenHeightMeters * 2;
    const eyeZ = facePos.z;
    
    const left = (-screenWidthMeters / 2 - eyeX) * near / eyeZ;
    const right = (screenWidthMeters / 2 - eyeX) * near / eyeZ;
    const bottom = (-screenHeightMeters / 2 - eyeY) * near / eyeZ;
    const top = (screenHeightMeters / 2 - eyeY) * near / eyeZ;
    
    const projMatrix = new THREE.Matrix4();
    projMatrix.makePerspective(left, right, top, bottom, near, far);
    
    return projMatrix;
}

async function processVideoFrame() {
    if (!isTracking || !video || !faceLandmarker) return;
    
    const startTimeMs = performance.now();
    const results = faceLandmarker.detectForVideo(video, startTimeMs);
    
    faceCanvasCtx.clearRect(0, 0, faceCanvas.width, faceCanvas.height);
    
    if (results.faceLandmarks && results.faceLandmarks.length > 0) {
        const facePos = calculateFacePosition(results.faceLandmarks);
        
        if (facePos) {
            const smoothedPos = smoothFacePosition(facePos);
            
            camera.projectionMatrix = createOffAxisProjection(smoothedPos);
            camera.position.set(smoothedPos.x * 2, smoothedPos.y * 2, 0);
            camera.lookAt(0, 0, 6);
            
            updateStatus(`Entering the Grid...`);
        }
        
        results.faceLandmarks[0].forEach((landmark, i) => {
            const x = landmark.x * faceCanvas.width;
            const y = landmark.y * faceCanvas.height;
            
            if (i === 33 || i === 362) {
                faceCanvasCtx.fillStyle = "#00ff00";
                faceCanvasCtx.fillRect(x - 3, y - 3, 6, 6);
            }
        });
    } else {
        camera.position.set(0, 0, 0);
        camera.lookAt(0, 0, 6);
        updateStatus("No face detected");
    }
}

function animate() {
    requestAnimationFrame(animate);
    
    scene.children.forEach(child => {
        if (child.isLineSegments && child.userData.rotationSpeed) {
            child.rotation.x += child.userData.rotationSpeed.x;
            child.rotation.y += child.userData.rotationSpeed.y;
            child.rotation.z += child.userData.rotationSpeed.z;
            
            child.position.y += Math.sin(Date.now() * child.userData.floatSpeed + child.userData.floatOffset) * 0.01;
        }
        
        if (child.isMesh && child.geometry.type === "SphereGeometry" && child.userData.light) {
            const time = Date.now() * child.userData.floatSpeed;
            child.position.y = child.userData.originalY + Math.sin(time + child.userData.floatOffset) * 2;
            child.userData.light.position.copy(child.position);
        }
    });
    
    processVideoFrame();
    renderer.render(scene, camera);
}

function onWindowResize() {
    CONFIG.screenWidth = window.innerWidth;
    CONFIG.screenHeight = window.innerHeight;
    
    camera.aspect = CONFIG.screenWidth / CONFIG.screenHeight;
    camera.updateProjectionMatrix();
    
    renderer.setSize(CONFIG.screenWidth, CONFIG.screenHeight);
}

function updateStatus(message) {
    document.getElementById("status").textContent = message;
}

async function start() {
    const instructionsDiv = document.getElementById("instructions");
    const startButton = document.getElementById("startButton");
    
    startButton.disabled = true;
    startButton.textContent = "Initializing...";
    
    updateStatus("Initializing retro arcade...");
    initThreeJS();
    
    updateStatus("Loading face tracking...");
    await initFaceLandmarker();
    
    updateStatus("Starting webcam...");
    const webcamOk = await initWebcam();
    
    if (!webcamOk) {
        startButton.textContent = "Webcam Error - Reload to try again";
        return;
    }
    
    video.style.display = "block";
    faceCanvas.style.display = "block";
    
    instructionsDiv.classList.add("hidden");
    
    isTracking = true;
    animate();
    
    updateStatus("Ready! Enter the digital world");
}

document.addEventListener("DOMContentLoaded", () => {
    const startButton = document.getElementById("startButton");
    startButton.addEventListener("click", start);
});