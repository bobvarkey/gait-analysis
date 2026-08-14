# Rearrange App with On-Device Vision & LiDAR Stack

Implement a architectural shift to emulate high-fidelity on-device analysis (simulating Apple's Vision and LiDAR frameworks) and reorganize the application UI to reflect clinical best practices for gait and hand tracking.

## Technical Changes

### UI & UX Rearrangement
- **Landing Page Refactor**: Update `src/pages/Index.tsx` to lead with "Core Tech: On-Device Vision" messaging.
- **Protocol Documentation**: Add clinical guidelines cards to Gait and Hand pages based on research-backed camera placement (45° oblique vs. sagittal).
- **Assessment Flow**:
    - **Gait**: Limit walkway protocol to ~4-6m in instructions to minimize drift.
    - **Hand**: Add "Iris-based scaling" calibration step to the pre-check to enable metric amplitude estimation.

### Simulation Layer (On-Device Vision)
- **Vision Logic**: Update `src/lib/poseDetection.ts` and `src/services/mediapipeProcessor.ts` (or create new Vision wrappers) to reflect the 19-joint body and 21-landmark hand models.
- **LiDAR Emulation**: Add depth-aware logic to `src/components/Motion3DViewer.tsx` to handle 3D joint-position time series.
- **Metrics Engine**:
    - **Gait**: Implement trajectories for ankle/foot keypoints to derive cadence and step length.
    - **Hand**: Implement FFT-based frequency analysis for tremor and thumb-to-index distance for tapping.

### Calibration & Parameters
- **Iris Scaling**: Add logic to use average iris diameter (11.7mm) as a constant ruler in hand analysis.
- **Recording Lock**: Ensure 60fps minimum for tapping/tremor in `VideoRecorder.tsx`.

## User-Facing Changes
- **Clinical Interface**: Clean, premium dark SaaS aesthetic with vibrant mint accents.
- **Guided Protocol**: Step-by-step instructions for specific camera angles (45° diagonal for hip/knee, sagittal for ankle).
- **Summary Reports**: Enhanced results including FFT frequency charts for tremors and gait symmetry metrics.
