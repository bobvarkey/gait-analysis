/**
 * Local Storage Service for iPhone
 *
 * Uses IndexedDB to store motion capture data locally on device.
 * Works offline without needing Supabase or any backend.
 */

import type { MotionCaptureResult, GaitMetrics3D } from './mediapipeProcessor';

export interface Patient {
  id: string;
  name: string;
  medicalRecordNumber?: string;
  createdAt: string;
}

export interface AnalysisRecord {
  id: string;
  patientId: string;
  sessionId: string;
  recordingDuration: number;
  frameCount: number;
  fps: number;
  motionData: MotionCaptureResult;
  gaitMetrics: GaitMetrics3D | null;
  createdAt: string;
}

const DB_NAME = 'GaitAnalysisDB';
const DB_VERSION = 1;

class LocalStorageService {
  private db: IDBDatabase | null = null;
  private initPromise: Promise<void> | null = null;

  constructor() {
    this.initPromise = this.init();
  }

  /**
   * Initialize IndexedDB
   */
  private async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Patients store
        if (!db.objectStoreNames.contains('patients')) {
          const patientStore = db.createObjectStore('patients', { keyPath: 'id' });
          patientStore.createIndex('name', 'name', { unique: false });
        }

        // Analyses store
        if (!db.objectStoreNames.contains('analyses')) {
          const analysisStore = db.createObjectStore('analyses', { keyPath: 'id' });
          analysisStore.createIndex('patientId', 'patientId', { unique: false });
          analysisStore.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
    });
  }

  /**
   * Wait for initialization
   */
  private async waitForInit(): Promise<void> {
    if (this.initPromise) {
      await this.initPromise;
    }
  }

  // ==================== PATIENTS ====================

  /**
   * Create a new patient
   */
  async createPatient(name: string, medicalRecordNumber?: string): Promise<Patient> {
    await this.waitForInit();

    const patient: Patient = {
      id: `patient_${Date.now()}`,
      name,
      medicalRecordNumber,
      createdAt: new Date().toISOString()
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['patients'], 'readwrite');
      const store = transaction.objectStore('patients');
      const request = store.add(patient);

      request.onsuccess = () => resolve(patient);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all patients
   */
  async getPatients(): Promise<Patient[]> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['patients'], 'readonly');
      const store = transaction.objectStore('patients');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get patient by ID
   */
  async getPatient(id: string): Promise<Patient | null> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['patients'], 'readonly');
      const store = transaction.objectStore('patients');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete patient
   */
  async deletePatient(id: string): Promise<void> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['patients'], 'readwrite');
      const store = transaction.objectStore('patients');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  // ==================== ANALYSES ====================

  /**
   * Save an analysis record
   */
  async saveAnalysis(
    patientId: string,
    motionData: MotionCaptureResult,
    gaitMetrics: GaitMetrics3D | null,
    recordingDuration: number
  ): Promise<AnalysisRecord> {
    await this.waitForInit();

    const record: AnalysisRecord = {
      id: `analysis_${Date.now()}`,
      patientId,
      sessionId: motionData.sessionId,
      recordingDuration,
      frameCount: motionData.frameCount,
      fps: motionData.fps,
      motionData,
      gaitMetrics,
      createdAt: new Date().toISOString()
    };

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['analyses'], 'readwrite');
      const store = transaction.objectStore('analyses');
      const request = store.add(record);

      request.onsuccess = () => resolve(record);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get analyses for a patient
   */
  async getPatientAnalyses(patientId: string): Promise<AnalysisRecord[]> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['analyses'], 'readonly');
      const store = transaction.objectStore('analyses');
      const index = store.index('patientId');
      const request = index.getAll(patientId);

      request.onsuccess = () => {
        const results = request.result as AnalysisRecord[];
        // Sort by createdAt descending
        results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(results);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get analysis by ID
   */
  async getAnalysis(id: string): Promise<AnalysisRecord | null> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['analyses'], 'readonly');
      const store = transaction.objectStore('analyses');
      const request = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Delete analysis
   */
  async deleteAnalysis(id: string): Promise<void> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['analyses'], 'readwrite');
      const store = transaction.objectStore('analyses');
      const request = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Get all analyses
   */
  async getAllAnalyses(): Promise<AnalysisRecord[]> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['analyses'], 'readonly');
      const store = transaction.objectStore('analyses');
      const request = store.getAll();

      request.onsuccess = () => {
        const results = request.result as AnalysisRecord[];
        // Sort by createdAt descending
        results.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(results);
      };
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Export all data
   */
  async exportAllData(): Promise<{ patients: Patient[]; analyses: AnalysisRecord[] }> {
    const [patients, analyses] = await Promise.all([
      this.getPatients(),
      new Promise<AnalysisRecord[]>((resolve, reject) => {
        this.waitForInit().then(() => {
          const transaction = this.db!.transaction(['analyses'], 'readonly');
          const store = transaction.objectStore('analyses');
          const request = store.getAll();

          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      })
    ]);

    return { patients, analyses };
  }

  /**
   * Import data
   */
  async importData(data: { patients: Patient[]; analyses: AnalysisRecord[] }): Promise<void> {
    await this.waitForInit();

    // Clear existing data
    await new Promise<void>((resolve, reject) => {
      const transaction = this.db!.transaction(['patients', 'analyses'], 'readwrite');
      transaction.objectStore('patients').clear();
      transaction.objectStore('analyses').clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });

    // Import patients
    for (const patient of data.patients) {
      await new Promise<void>((resolve, reject) => {
        const transaction = this.db!.transaction(['patients'], 'readwrite');
        const store = transaction.objectStore('patients');
        const request = store.add(patient);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }

    // Import analyses
    for (const analysis of data.analyses) {
      await new Promise<void>((resolve, reject) => {
        const transaction = this.db!.transaction(['analyses'], 'readwrite');
        const store = transaction.objectStore('analyses');
        const request = store.add(analysis);
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
      });
    }
  }

  /**
   * Clear all data
   */
  async clearAllData(): Promise<void> {
    await this.waitForInit();

    return new Promise((resolve, reject) => {
      const transaction = this.db!.transaction(['patients', 'analyses'], 'readwrite');
      transaction.objectStore('patients').clear();
      transaction.objectStore('analyses').clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  }

  /**
   * Get storage usage
   */
  async getStorageUsage(): Promise<{ used: number; total: number }> {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      const estimate = await navigator.storage.estimate();
      return {
        used: estimate.usage || 0,
        total: estimate.quota || 0
      };
    }
    return { used: 0, total: 0 };
  }
}

// Export singleton
export const localStorage = new LocalStorageService();
export default localStorage;