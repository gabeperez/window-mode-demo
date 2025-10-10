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
let fish = [];

function initThreeJS() {
    const canvas = document.getElementById("webglCanvas");
    
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x001a33);
    scene.fog = new THREE.Fog(0x001a33, 5, 25);
    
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
    
    const ambientLight = new THREE.AmbientLight(0x4488ff, 0.4);
    scene.add(ambientLight);
    
    const sunlight = new THREE.DirectionalLight(0x88ccff, 0.8);
    sunlight.position.set(0, 10, -5);
    scene.add(sunlight);
    
    const causticLight = new THREE.PointLight(0x66aaff, 1, 20);
    causticLight.position.set(0, 5, 5);
    scene.add(causticLight);
    
    createUnderwaterScene();
    
    window.addEventListener("resize", onWindowResize);
}

function createUnderwaterScene() {
    const floorGeometry = new THREE.PlaneGeometry(30, 30, 20, 20);
    const floorMaterial = new THREE.MeshPhongMaterial({
        color: 0x2a5a7a,
        flatShading: true,
        side: THREE.DoubleSide
    });
    
    const positions = floorGeometry.attributes.position;
    for (let i = 0; i < positions.count; i++) {
        positions.setZ(i, Math.random() * 0.5);
    }
    positions.needsUpdate = true;
    floorGeometry.computeVertexNormals();
    
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -4;
    floor.position.z = 10;
    scene.add(floor);
    
    const coralColors = [0xff6b9d, 0xfeca57, 0x48dbfb, 0xff9ff3, 0xee5a6f];
    
    for (let i = 0; i < 15; i++) {
        const coralType = Math.floor(Math.random() * 3);
        let geometry;
        
        if (coralType === 0) {
            geometry = new THREE.CylinderGeometry(0.1, 0.2, 1 + Math.random(), 8);
        } else if (coralType === 1) {
            geometry = new THREE.DodecahedronGeometry(0.3 + Math.random() * 0.3);
        } else {
            geometry = new THREE.ConeGeometry(0.15, 0.8 + Math.random() * 0.5, 8);
        }
        
        const material = new THREE.MeshPhongMaterial({
            color: coralColors[Math.floor(Math.random() * coralColors.length)],
            flatShading: true,
            shininess: 30
        });
        
        const coral = new THREE.Mesh(geometry, material);
        coral.position.x = (Math.random() - 0.5) * 15;
        coral.position.y = -3.5 + Math.random() * 0.5;
        coral.position.z = 8 + Math.random() * 8;
        coral.rotation.y = Math.random() * Math.PI * 2;
        
        coral.userData = {
            swaySpeed: 0.0005 + Math.random() * 0.0005,
            swayAmount: 0.05 + Math.random() * 0.05,
            swayOffset: Math.random() * Math.PI * 2
        };
        
        scene.add(coral);
    }
    
    const fishColors = [0xffa502, 0xff6348, 0x1e90ff, 0xfffa65, 0xff6b9d];
    
    for (let i = 0; i < 12; i++) {
        const fishGeometry = new THREE.ConeGeometry(0.2, 0.6, 3);
        const fishMaterial = new THREE.MeshPhongMaterial({
            color: fishColors[Math.floor(Math.random() * fishColors.length)],
            flatShading: true,
            shininess: 50
        });
        
        const fishMesh = new THREE.Mesh(fishGeometry, fishMaterial);
        fishMesh.rotation.z = Math.PI / 2;
        
        const angle = (i / 12) * Math.PI * 2;
        const radius = 4 + Math.random() * 3;
        fishMesh.position.x = Math.cos(angle) * radius;
        fishMesh.position.y = (Math.random() - 0.5) * 4;
        fishMesh.position.z = Math.sin(angle) * radius + 6;
        
        fishMesh.userData = {
            swimSpeed: 0.0005 + Math.random() * 0.001,
            swimRadius: radius,
            swimAngle: angle,
            bobSpeed: 0.001 + Math.random() * 0.001,
            bobAmount: 0.3 + Math.random() * 0.3,
            bobOffset: Math.random() * Math.PI * 2,
            originalY: fishMesh.position.y
        };
        
        fish.push(fishMesh);
        scene.add(fishMesh);
    }
    
    const bubbleGeometry = new THREE.SphereGeometry(0.1, 8, 8);
    const bubbleMaterial = new THREE.MeshPhongMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.4,
        shininess: 100
    });
    
    for (let i = 0; i < 30; i++) {
        const bubble = new THREE.Mesh(bubbleGeometry, bubbleMaterial);
        bubble.position.x = (Math.random() - 0.5) * 20;
        bubble.position.y = -4 + Math.random() * 2;
        bubble.position.z = (Math.random() - 0.5) * 20 + 10;
        
        bubble.userData = {
            riseSpeed: 0.01 + Math.random() * 0.02,
            wobbleSpeed: 0.002 + Math.random() * 0.003,
            wobbleAmount: 0.1 + Math.random() * 0.1,
            wobbleOffset: Math.random() * Math.PI * 2,
            originalX: bubble.position.x
        };
        
        scene.add(bubble);
    }
    
    for (let i = 0; i < 8; i++) {
        const kelpGeometry = new THREE.CylinderGeometry(0.1, 0.15, 2 + Math.random() * 2, 8);
        const kelpMaterial = new THREE.MeshPhongMaterial({
            color: 0x2d5016,
            flatShading: false,
            shininess: 10
        });
        
        const kelp = new THREE.Mesh(kelpGeometry, kelpMaterial);
        kelp.position.x = (Math.random() - 0.5) * 15;
        kelp.position.y = -3;
        kelp.position.z = 7 + Math.random() * 10;
        
        kelp.userData = {
            swaySpeed: 0.001 + Math.random() * 0.001,
            swayAmount: 0.1 + Math.random() * 0.1,
            swayOffset: Math.random() * Math.PI * 2
        };
        
        scene.add(kelp);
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
            camera.lookAt(0, 0, 8);
            
            updateStatus(`Diving deep...`);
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
        camera.lookAt(0, 0, 8);
        updateStatus("No face detected");
    }
}

function animate() {
    requestAnimationFrame(animate);
    
    const time = Date.now();
    
    fish.forEach(fishMesh => {
        const userData = fishMesh.userData;
        userData.swimAngle += userData.swimSpeed;
        
        fishMesh.position.x = Math.cos(userData.swimAngle) * userData.swimRadius;
        fishMesh.position.z = Math.sin(userData.swimAngle) * userData.swimRadius + 6;
        fishMesh.position.y = userData.originalY + Math.sin(time * userData.bobSpeed + userData.bobOffset) * userData.bobAmount;
        
        fishMesh.rotation.y = -userData.swimAngle + Math.PI / 2;
    });
    
    scene.children.forEach(child => {
        if ((child.geometry && (child.geometry.type === "CylinderGeometry" || child.geometry.type === "ConeGeometry" || child.geometry.type === "DodecahedronGeometry")) && child.userData.swaySpeed) {
            const sway = Math.sin(time * child.userData.swaySpeed + child.userData.swayOffset) * child.userData.swayAmount;
            child.rotation.z = sway;
        }
        
        if (child.geometry && child.geometry.type === "SphereGeometry" && child.userData.riseSpeed) {
            child.position.y += child.userData.riseSpeed;
            child.position.x = child.userData.originalX + Math.sin(time * child.userData.wobbleSpeed + child.userData.wobbleOffset) * child.userData.wobbleAmount;
            
            if (child.position.y > 5) {
                child.position.y = -4;
            }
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
    
    updateStatus("Initializing underwater scene...");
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
    
    updateStatus("Ready! Explore the ocean");
}

document.addEventListener("DOMContentLoaded", () => {
    const startButton = document.getElementById("startButton");
    startButton.addEventListener("click", start);
});