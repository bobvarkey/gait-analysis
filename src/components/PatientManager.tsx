import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Patient } from '../types';
import { UserPlus, Users, X, Check } from 'lucide-react';

interface PatientManagerProps {
  onSelectPatient: (patient: Patient | null) => void;
  selectedPatient: Patient | null;
}

export default function PatientManager({ onSelectPatient, selectedPatient }: PatientManagerProps) {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isAddingPatient, setIsAddingPatient] = useState(false);
  const [newPatientName, setNewPatientName] = useState('');
  const [newPatientDOB, setNewPatientDOB] = useState('');
  const [newPatientMRN, setNewPatientMRN] = useState('');

  useEffect(() => {
    loadPatients();
  }, []);

  const loadPatients = async () => {
    const { data, error } = await supabase
      .from('patients')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error loading patients:', error);
      return;
    }

    setPatients(data || []);
  };

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatientName.trim()) return;

    const { data, error } = await supabase
      .from('patients')
      .insert({
        name: newPatientName.trim(),
        date_of_birth: newPatientDOB || null,
        medical_record_number: newPatientMRN.trim() || null,
      })
      .select()
      .single();

    if (error) {
      console.error('Error adding patient:', error);
      return;
    }

    setPatients([data, ...patients]);
    setNewPatientName('');
    setNewPatientDOB('');
    setNewPatientMRN('');
    setIsAddingPatient(false);
  };

  return (
    <div className="bg-white rounded-xl shadow-lg p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <Users className="w-6 h-6 text-blue-600" />
          <h2 className="text-2xl font-bold text-gray-900">Patients</h2>
        </div>
        <button
          onClick={() => setIsAddingPatient(!isAddingPatient)}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors flex items-center space-x-2"
        >
          {isAddingPatient ? (
            <>
              <X className="w-5 h-5" />
              <span>Cancel</span>
            </>
          ) : (
            <>
              <UserPlus className="w-5 h-5" />
              <span>Add Patient</span>
            </>
          )}
        </button>
      </div>

      {isAddingPatient && (
        <form onSubmit={handleAddPatient} className="mb-6 p-4 bg-blue-50 rounded-lg border-2 border-blue-200">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Patient Name *
              </label>
              <input
                type="text"
                value={newPatientName}
                onChange={(e) => setNewPatientName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Date of Birth
                </label>
                <input
                  type="date"
                  value={newPatientDOB}
                  onChange={(e) => setNewPatientDOB(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Medical Record Number
                </label>
                <input
                  type="text"
                  value={newPatientMRN}
                  onChange={(e) => setNewPatientMRN(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-gray-300 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium hover:bg-blue-700 transition-colors flex items-center justify-center space-x-2"
            >
              <Check className="w-5 h-5" />
              <span>Add Patient</span>
            </button>
          </div>
        </form>
      )}

      <div className="space-y-2 max-h-96 overflow-y-auto">
        {patients.length === 0 ? (
          <p className="text-center text-gray-500 py-8">No patients yet. Add your first patient to begin.</p>
        ) : (
          patients.map((patient) => (
            <button
              key={patient.id}
              onClick={() => onSelectPatient(patient.id === selectedPatient?.id ? null : patient)}
              className={`w-full text-left p-4 rounded-lg border-2 transition-all ${
                selectedPatient?.id === patient.id
                  ? 'bg-blue-50 border-blue-500 shadow-md'
                  : 'bg-gray-50 border-gray-200 hover:border-blue-300 hover:bg-blue-50'
              }`}
            >
              <p className="font-semibold text-gray-900">{patient.name}</p>
              {patient.medical_record_number && (
                <p className="text-sm text-gray-600 mt-1">MRN: {patient.medical_record_number}</p>
              )}
              {patient.date_of_birth && (
                <p className="text-sm text-gray-600">DOB: {new Date(patient.date_of_birth).toLocaleDateString()}</p>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
