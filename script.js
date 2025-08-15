// --- 1. GLOBAL VARIABLE DECLARATIONS ---
// All DOM element references (will be assigned in getDOMElements)
let cameraFeed, captureButton, photoPreviewContainer, photoPreview,
    tagInput, saveButton, uploadInput, photoGallery, photoCanvas,
    retakeButton, fullscreenModal, modalImage, closeButton, searchInput,
    captureModal, takePhotoBtn, cancelCaptureBtn;

// Application State
let capturedImageBlob = null;
let currentSearchId = 0; // For managing live search race conditions

// IPFS and OrbitDB State
let ipfs = null;
let orbitdb = null;
let photosDB = null; // FIX: Ensure this is 'photosDB' to match all usage

// FIX: Define the shared OrbitDB address here. You can change it if you want a fresh DB instance.
// Make sure this is consistent across all instances if you want them to sync.
//const ORBITDB_SHARED_ADDRESS = '/orbitdb/zdpuB3B5R5qvNzxXUDp6S64asSaJcC27GQpBk7pEfGVaiN7jv/berlin-photos-master-DB'; // <--- VERIFY THIS ADDRESS IS YOURS


// --- 2. ALL FUNCTION DEFINITIONS (DEFINED BEFORE THEY ARE CALLED IN THE WINDOW.ONLOAD) ---

// Gets all DOM elements and sets up initial event listeners
function getDOMElements() {
    cameraFeed = document.getElementById('camera-feed');
    captureButton = document.getElementById('capture-button');
    photoPreviewContainer = document.getElementById('photo-preview-container');
    photoPreview = document.getElementById('photo-preview');
    tagInput = document.getElementById('tag-input');
    saveButton = document.getElementById('save-button');
    photoGallery = document.getElementById('photo-gallery');
    photoCanvas = document.getElementById('photo-canvas');
    retakeButton = document.getElementById('retake-button');
    fullscreenModal = document.getElementById('fullscreen-modal');
    modalImage = document.getElementById('modal-image');
    closeButton = document.querySelector('.close-button');
    uploadInput = document.getElementById('upload-input');
    searchInput = document.getElementById('search-input');
    captureModal = document.getElementById('capture-modal');
    takePhotoBtn = document.getElementById('take-photo-btn');
    cancelCaptureBtn = document.getElementById('cancel-capture-btn');

    // Event Listener Setup
    captureButton.addEventListener('click', openCaptureModal);
    takePhotoBtn.addEventListener('click', capturePhoto);
    cancelCaptureBtn.addEventListener('click', closeCaptureModal);
    uploadInput.addEventListener('change', processUploadedFile);
    retakeButton.addEventListener('click', retakePhoto);
    saveButton.addEventListener('click', savePhoto);
    searchInput.addEventListener('input', handleSearch);
    closeButton.addEventListener('click', closeModal);
    fullscreenModal.addEventListener('click', (event) => {
        if (event.target === fullscreenModal) {
            closeModal();
        }
    });
}

// Core function to initialize IPFS and OrbitDB
async function initializeDistributedDB() {
    try {
        console.log("Waiting for IPFS and OrbitDB libraries to load...");

        if (typeof IpfsCore === 'undefined' || typeof OrbitDB === 'undefined') {
            throw new Error("IPFS or OrbitDB libraries not found. Check the script tags in your HTML.");
        }

        console.log("Initializing IPFS node as a client to local go-ipfs daemon...");
        // FIX: Connect to a local go-ipfs daemon
        // Default API port for go-ipfs is 5001. Ensure your daemon is running.
        ipfs = await IpfsCore.create({
            type: 'go', // CRUCIAL: Tells ipfs-core to connect to an external 'go' daemon
            // No 'repo' needed here if type is 'go', as the daemon manages the repo
            host: '127.0.0.1', // Your local machine's IP (for the daemon)
            port: 5001,       // Default IPFS API port
            protocol: 'http', // Use http to connect to the daemon's API
            api: '/api/v0',   // Default API path
        });

        console.log("IPFS Node is ready.");
        const nodeId = await ipfs.id();
        console.log("IPFS Node ID:", nodeId.id);

        console.log("Initializing OrbitDB...");
        orbitdb = await OrbitDB.createInstance(ipfs);
        console.log("OrbitDB is ready.");


	    photosDB = await orbitdb.log('berlin-photos-master-DB', { // Unique, temporary name
            accessController: {
                write: ['*'] // Allow anyone to write to it for testing purposes
            }
        });
        console.log(`Database opened. Address: ${photosDB.address.toString()}`);

        await photosDB.load(); // Explicitly load the database contents
        await seedDatabaseIfNeeded(); // Run seeding after database is loaded
        loadPhotosFromDB(); // Display initial photos after seeding check

        // Real-time event listeners
        photosDB.events.on('replicated', (address) => {
            console.log(`Database replicated from ${address}. Reloading gallery...`);
            loadPhotosFromDB();
        });

        photosDB.events.on('write', (address, entry) => {
            console.log(`Local write by ${address}. Hash: ${entry.hash}. Reloading gallery...`);
            loadPhotosFromDB();
        });

    } catch (error) {
        console.error("Failed to initialize IPFS/OrbitDB:", error);
        alert("Could not connect to the distributed network. Please check your network and try again. Error: " + error.message);
    }
}

// Handles live search input
function handleSearch(event) {
    const searchTerm = event.target.value.trim().toLowerCase();
    currentSearchId++;
    loadPhotosFromDB(searchTerm, currentSearchId); // Pass the ID to the loader
}

// Opens the camera capture modal
async function openCaptureModal() {
    captureModal.style.display = 'flex';
    await startCamera();
}

// Closes the camera capture modal and stops camera stream
function closeCaptureModal() {
    captureModal.style.display = 'none';
    if (mediaStream) {
        mediaStream.getTracks().forEach(track => track.stop());
        mediaStream = null;
    }
}

// Starts the camera stream
async function startCamera() {
    try {
        if (!cameraFeed) {
            console.error("Camera feed element not found!");
            return;
        }
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
        cameraFeed.srcObject = mediaStream;
        takePhotoBtn.disabled = false;
    } catch (error) {
        console.error('Error accessing camera:', error);
        alert('Could not access camera. Please ensure it is not in use and permissions are granted.');
        closeCaptureModal();
    }
}

// Processes an uploaded file (reads, converts, prepares for save)
async function processUploadedFile(event) {
    const file = event.target.files[0];
    if (!file || !file.type.startsWith('image/')) {
        alert('Please select an image file.');
        return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
        const imageDataURL = e.target.result;
        const img = new Image();
        img.onload = () => {
            photoCanvas.width = img.width;
            photoCanvas.height = img.height;
            const context = photoCanvas.getContext('2d');
            context.drawImage(img, 0, 0, photoCanvas.width, photoCanvas.height);
            photoPreview.src = photoCanvas.toDataURL('image/png');
            photoCanvas.toBlob((blob) => {
                if (blob) {
                    capturedImageBlob = blob;
                    console.log('Uploaded image converted to WebP Blob:', blob);
                    saveButton.disabled = false;
                } else {
                    console.error('Failed to convert uploaded image to WebP Blob.');
                    saveButton.disabled = true;
                }
            }, 'image/webp', 0.8);
            saveButton.disabled = true;
            photoPreviewContainer.style.display = 'flex';
        };
        img.src = imageDataURL;
    };
    reader.readAsDataURL(file);
}

// Captures a photo from the live camera feed
function capturePhoto() {
    if (!mediaStream) {
        console.error("Cannot capture photo, camera stream is not active.");
        return;
    }
    photoCanvas.width = cameraFeed.videoWidth;
    photoCanvas.height = cameraFeed.videoHeight;
    const context = photoCanvas.getContext('2d');
    context.drawImage(cameraFeed, 0, 0, photoCanvas.width, photoCanvas.height);
    closeCaptureModal();
    photoCanvas.toBlob((blob) => {
        if (blob) {
            capturedImageBlob = blob;
            console.log('Image converted into WebP Blob:', blob);
            saveButton.disabled = false;
        } else {
            console.error('Failed to create WebP Blob.');
            saveButton.disabled = true;
        }
    }, 'image/webp', 0.8);
    photoPreview.src = photoCanvas.toDataURL('image/png');
    photoPreviewContainer.style.display = 'flex';
    saveButton.disabled = true;
}

// Resets the photo preview area
function retakePhoto() {
    photoPreview.src = '';
    tagInput.value = '';
    capturedImageBlob = null;
    saveButton.disabled = true;
    photoPreviewContainer.style.display = 'none';
}

// Saves the photo data to OrbitDB
async function savePhoto() {
    if (!photosDB) {
        console.error('OrbitDB database not initialized.');
        alert('Cannot save: Database not ready.');
        return;
    }
    if (!capturedImageBlob) {
        console.error('No image captured to save.');
        alert('Please take or upload a photo first.');
        return;
    }

    const tags = tagInput.value.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);
    const reader = new FileReader();
    reader.readAsDataURL(capturedImageBlob);

    reader.onloadend = async () => {
        const base64Image = reader.result;
        const photoData = {
            base64Image: base64Image,
            tags: tags,
            timestamp: Date.now(),
        };
        try {
            const hash = await photosDB.add(photoData);
            console.log('Photo added to OrbitDB with hash:', hash);
            alert('Photo saved to the distributed gallery!');
            retakePhoto(); // Reset UI
        } catch (error) {
            console.error('Error adding photo to OrbitDB:', error);
            alert('Failed to save photo to the distributed gallery.');
        } finally {
            saveButton.disabled = true;
        }
    };
    reader.onerror = (error) => {
        console.error('Error reading Blob for saving:', error);
        alert('Error processing photo for save.');
        saveButton.disabled = true;
    };
}

// Opens the full-screen image modal
function openModal(imageSrc) {
    modalImage.src = imageSrc;
    fullscreenModal.style.display = 'flex';
}

// Closes the full-screen image modal
function closeModal() {
    fullscreenModal.style.display = 'none';
    modalImage.src = '';
}

// Loads and displays photos from OrbitDB
async function loadPhotosFromDB(searchTerm = '', searchId = 0) {
    if (!photosDB) {
        console.warn('OrbitDB database not ready, cannot load photos yet.');
        return;
    }
    photoGallery.innerHTML = '';
    try {
        const allEntries = photosDB.iterator({ limit: -1 }).collect();
        let photosToDisplay = [];
        if (searchTerm === '') {
            photosToDisplay = allEntries;
        } else {
            photosToDisplay = allEntries.filter(entry =>
                entry.payload.value.tags &&
                Array.isArray(entry.payload.value.tags) &&
                entry.payload.value.tags.some(tag => tag.toLowerCase().includes(searchTerm))
            );
        }
        if (searchId === 0 || searchId === currentSearchId) {
             displayPhotos(photosToDisplay.map(entry => entry.payload.value));
        } else {
            console.log(`Discarding old search results for "${searchTerm}" (ID: ${searchId}, Current: ${currentSearchId})`);
        }
    } catch (error) {
        console.error('Error loading photos from OrbitDB:', error);
        photoGallery.innerHTML = '<p class="no-results">Error loading moments.</p>';
    }
}

// Displays photos in the gallery
function displayPhotos(photos) {
    photoGallery.innerHTML = '';
    if (photos.length === 0) {
        photoGallery.innerHTML = '<p class="no-results">No moments found.</p>';
        return;
    }
    photos.forEach(photo => {
        const photoCard = document.createElement('div');
        photoCard.className = 'photo-card';
        const img = document.createElement('img');
        img.src = photo.base64Image;
        img.alt = photo.tags.join(', ') || 'Tagged Moment';
        img.dataset.imageUrl = photo.base64Image;
        img.addEventListener('click', (e) => openModal(e.target.dataset.imageUrl));
        const tagsElement = document.createElement('p');
        tagsElement.textContent = photo.tags.join(', ');
        photoCard.appendChild(img);
        photoCard.appendChild(tagsElement);
        photoGallery.appendChild(photoCard);
    });
}

// Handles general database errors
function handleDBError(event) {
    console.error('Database Error:', event.target.error);
}

// Seeds initial photos into OrbitDB if they don't exist
async function seedDatabaseIfNeeded() {
    if (!photosDB) {
        console.warn("OrbitDB database not ready for seeding.");
        return;
    }
    console.log("Checking if database needs seeding...");
    const seedPhotos = [
        { seedId: 'berlin-01', path: 'images/20250714_125824.jpg', tags: ['berlin', 'gate', 'architecture'] },
        { seedId: 'berlin-02', path: 'images/20250714_151002.jpg', tags: ['berlin', 'art', 'wall'] },
        { seedId: 'berlin-03', path: 'images/20250714_151357.jpg', tags: ['berlin', 'architecture', 'city'] },
        { seedId: 'berlin-04', path: 'images/20250714_152217.jpg', tags: ['berlin', 'food', 'street'] },
        { seedId: 'berlin-05', path: 'images/20250714_152824.jpg', tags: ['berlin', 'museum', 'culture'] },
    ];

    const existingSeedIds = new Set(photosDB.iterator({ limit: -1 }).collect().filter(entry => entry.payload.value.seedId).map(entry => entry.payload.value.seedId));

    for (const photo of seedPhotos) {
        if (!existingSeedIds.has(photo.seedId)) {
            console.log(`Seeding photo: ${photo.seedId}`);
            try {
                const response = await fetch(photo.path);
                if (!response.ok) throw new Error(`HTTP error! status: ${response.status} for ${photo.path}`);
                const imageBlob = await response.blob();
                const reader = new FileReader();
                await new Promise((resolve, reject) => {
                    reader.onloadend = () => resolve();
                    reader.onerror = reject;
                    reader.readAsDataURL(imageBlob);
                });
                const base64Image = reader.result;
                const photoData = {
                    base64Image: base64Image,
                    tags: photo.tags,
                    timestamp: Date.now(),
                    seedId: photo.seedId
                };
                await photosDB.add(photoData);
                console.log(`Successfully seeded ${photo.seedId}`);
            } catch (error) {
                console.error(`Failed to seed image at ${photo.path}:`, error);
            }
        } else {
            console.log(`Seed photo ${photo.seedId} already exists.`);
        }
    }
}


// --- 3. WINDOW LOAD EVENT LISTENER (AT THE VERY END) ---
window.addEventListener('load', async () => {
    getDOMElements(); // Get all DOM references and set up base event listeners
    await initializeDistributedDB(); // Initialize IPFS and OrbitDB
    captureButton.disabled = false; // Enable capture button only after DB is ready
});