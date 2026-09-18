import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import axios from 'axios';
import { ClipboardList, Plus, X, Check, AlertCircle, Heart, Pill, User, Shield, Loader2 } from 'lucide-react';

const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

const IntakeFormPage = () => {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  
  const [info, setInfo] = useState(null);

  // Form State
  const [personalInfo, setPersonalInfo] = useState({
    dateOfBirth: '',
    gender: 'MALE',
    bloodType: 'O+',
    nationality: '',
    emergencyContactName: '',
    emergencyContactPhone: ''
  });

  const [allergies, setAllergies] = useState([]);
  const [chronicConditions, setChronicConditions] = useState([]);
  const [medications, setMedications] = useState([]);

  useEffect(() => {
    const fetchInfo = async () => {
      try {
        setLoading(true);
        const response = await axios.get(`${baseUrl}/intake-form/${token}/info`);
        
        if (response.data.alreadyCompleted) {
          setIsCompleted(true);
        } else {
          setInfo(response.data);
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Invalid or expired token.');
      } finally {
        setLoading(false);
      }
    };

    fetchInfo();
  }, [token]);

  const handlePersonalInfoChange = (e) => {
    const { name, value } = e.target;
    setPersonalInfo(prev => ({ ...prev, [name]: value }));
  };

  // Allergies handlers
  const addAllergy = () => {
    setAllergies([...allergies, { allergen: '', severity: 'Moderate', reaction: '' }]);
  };
  const updateAllergy = (index, field, value) => {
    const newAllergies = [...allergies];
    newAllergies[index][field] = value;
    setAllergies(newAllergies);
  };
  const removeAllergy = (index) => {
    setAllergies(allergies.filter((_, i) => i !== index));
  };

  // Conditions handlers
  const addCondition = () => {
    setChronicConditions([...chronicConditions, { conditionName: '', diagnosedDate: '' }]);
  };
  const updateCondition = (index, field, value) => {
    const newConditions = [...chronicConditions];
    newConditions[index][field] = value;
    setChronicConditions(newConditions);
  };
  const removeCondition = (index) => {
    setChronicConditions(chronicConditions.filter((_, i) => i !== index));
  };

  // Medications handlers
  const addMedication = () => {
    setMedications([...medications, { drugName: '', dosage: '', frequency: '' }]);
  };
  const updateMedication = (index, field, value) => {
    const newMedications = [...medications];
    newMedications[index][field] = value;
    setMedications(newMedications);
  };
  const removeMedication = (index) => {
    setMedications(medications.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setIsSubmitting(true);
      setError(null);
      
      const payload = {
        personalInfo,
        allergies,
        chronicConditions,
        medications
      };

      await axios.post(`${baseUrl}/intake-form/${token}/submit`, payload);
      setSuccess(true);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit form. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Styles
  const containerStyle = {
    minHeight: '100vh',
    backgroundColor: 'var(--bg-page, #0A0A0A)',
    color: 'var(--text-primary, #F3F4F6)',
    padding: '2rem 1rem',
    fontFamily: 'inherit'
  };

  const cardStyle = {
    maxWidth: '800px',
    margin: '0 auto',
    backgroundColor: 'var(--bg-surface, #111111)',
    borderRadius: '12px',
    border: '1px solid var(--border, #262626)',
    overflow: 'hidden',
    boxShadow: '0 4px 6px rgba(0,0,0,0.3)'
  };

  const headerStyle = {
    padding: '2rem',
    borderBottom: '1px solid var(--border, #262626)',
    textAlign: 'center'
  };

  const sectionStyle = {
    padding: '2rem',
    borderBottom: '1px solid var(--border, #262626)'
  };

  const inputStyle = {
    width: '100%',
    backgroundColor: 'var(--bg-input, #1A1A1A)',
    border: '1px solid var(--border, #262626)',
    color: 'var(--text-primary, #F3F4F6)',
    padding: '0.75rem 1rem',
    borderRadius: '8px',
    outline: 'none',
    transition: 'border-color 0.2s',
    marginTop: '0.25rem'
  };

  const labelStyle = {
    display: 'block',
    fontSize: '0.875rem',
    color: 'var(--text-muted, #A3A3A3)',
    marginBottom: '0.25rem',
    fontWeight: '500'
  };

  const btnGoldStyle = {
    backgroundColor: '#E0AA3E',
    color: '#000000',
    border: 'none',
    padding: '1rem',
    width: '100%',
    borderRadius: '8px',
    fontWeight: '600',
    fontSize: '1rem',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    transition: 'opacity 0.2s'
  };

  const btnAddStyle = {
    backgroundColor: 'transparent',
    color: '#E0AA3E',
    border: '1px dashed #E0AA3E',
    padding: '0.75rem',
    width: '100%',
    borderRadius: '8px',
    fontWeight: '500',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '0.5rem',
    marginTop: '1rem'
  };

  if (loading) {
    return (
      <div style={containerStyle} className="flex items-center justify-center">
        <div style={{ textAlign: 'center', color: '#E0AA3E' }}>
          <Loader2 className="animate-spin mb-4 mx-auto" size={48} />
          <p>Loading your form...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={containerStyle} className="flex items-center justify-center">
        <div style={cardStyle} className="p-8 text-center">
          <AlertCircle size={48} color="#ef4444" className="mx-auto mb-4" />
          <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '1rem' }}>Form Unavailable</h2>
          <p style={{ color: 'var(--text-muted, #A3A3A3)' }}>{error}</p>
        </div>
      </div>
    );
  }

  if (isCompleted || success) {
    return (
      <div style={containerStyle} className="flex items-center justify-center">
        <div style={cardStyle} className="p-8 text-center max-w-md w-full">
          <div style={{ width: '80px', height: '80px', borderRadius: '50%', backgroundColor: 'rgba(224, 170, 62, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem' }}>
            <Check size={40} color="#E0AA3E" />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', marginBottom: '1rem' }}>Thank You</h2>
          <p style={{ color: 'var(--text-muted, #A3A3A3)' }}>
            {success ? "Your medical information has been submitted successfully." : "This intake form has already been completed."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div style={containerStyle}>
      <form style={cardStyle} onSubmit={handleSubmit}>
        
        {/* Header */}
        <div style={headerStyle}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', marginBottom: '1rem', color: '#E0AA3E' }}>
            <ClipboardList size={32} />
            <h1 style={{ fontSize: '2rem', fontWeight: 'bold', margin: 0, letterSpacing: '-0.025em' }}>Tebrazi</h1>
          </div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: '600', marginBottom: '0.5rem' }}>Patient Intake Form</h2>
          <p style={{ color: 'var(--text-muted, #A3A3A3)', maxWidth: '400px', margin: '0 auto', fontSize: '0.9rem' }}>
            {info?.physicianName 
              ? `Dr. ${info.physicianName} has requested you to fill in your medical information.`
              : 'Please fill in your medical information below.'}
          </p>
        </div>

        {/* Section 1: Personal Info */}
        <div style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#E0AA3E', marginBottom: '1.5rem' }}>
            <User size={20} />
            <h3 style={{ fontSize: '1.125rem', fontWeight: '600', margin: 0 }}>Personal Information</h3>
          </div>
          
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={labelStyle}>Date of Birth</label>
              <input 
                type="date" 
                style={inputStyle} 
                name="dateOfBirth"
                value={personalInfo.dateOfBirth}
                onChange={handlePersonalInfoChange}
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Gender</label>
              <select 
                style={inputStyle}
                name="gender"
                value={personalInfo.gender}
                onChange={handlePersonalInfoChange}
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Blood Type</label>
              <select 
                style={inputStyle}
                name="bloodType"
                value={personalInfo.bloodType}
                onChange={handlePersonalInfoChange}
              >
                {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Nationality</label>
              <input 
                type="text" 
                style={inputStyle} 
                name="nationality"
                value={personalInfo.nationality}
                onChange={handlePersonalInfoChange}
                placeholder="e.g. American"
              />
            </div>
            <div>
              <label style={labelStyle}>Emergency Contact Name</label>
              <input 
                type="text" 
                style={inputStyle} 
                name="emergencyContactName"
                value={personalInfo.emergencyContactName}
                onChange={handlePersonalInfoChange}
                placeholder="Name"
                required
              />
            </div>
            <div>
              <label style={labelStyle}>Emergency Contact Phone</label>
              <input 
                type="tel" 
                style={inputStyle} 
                name="emergencyContactPhone"
                value={personalInfo.emergencyContactPhone}
                onChange={handlePersonalInfoChange}
                placeholder="Phone number"
                required
              />
            </div>
          </div>
        </div>

        {/* Section 2: Allergies */}
        <div style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#E0AA3E', marginBottom: '1.5rem' }}>
            <Shield size={20} />
            <h3 style={{ fontSize: '1.125rem', fontWeight: '600', margin: 0 }}>Allergies</h3>
          </div>
          
          {allergies.length === 0 && <p style={{ color: 'var(--text-dim, #737373)', fontSize: '0.9rem', fontStyle: 'italic' }}>No allergies added.</p>}
          
          {allergies.map((allergy, index) => (
            <div key={index} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', marginBottom: '1rem', backgroundColor: 'var(--bg-input, #1A1A1A)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border, #262626)' }}>
              <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={labelStyle}>Allergen</label>
                  <input type="text" style={inputStyle} placeholder="e.g. Peanuts" value={allergy.allergen} onChange={(e) => updateAllergy(index, 'allergen', e.target.value)} required />
                </div>
                <div>
                  <label style={labelStyle}>Severity</label>
                  <select style={inputStyle} value={allergy.severity} onChange={(e) => updateAllergy(index, 'severity', e.target.value)}>
                    <option value="Mild">Mild</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Severe">Severe</option>
                  </select>
                </div>
                <div>
                  <label style={labelStyle}>Reaction</label>
                  <input type="text" style={inputStyle} placeholder="e.g. Rash, Anaphylaxis" value={allergy.reaction} onChange={(e) => updateAllergy(index, 'reaction', e.target.value)} />
                </div>
              </div>
              <button type="button" onClick={() => removeAllergy(index)} style={{ background: 'none', border: 'none', color: 'var(--text-muted, #A3A3A3)', cursor: 'pointer', padding: '0.5rem', marginTop: '1.2rem' }}>
                <X size={20} />
              </button>
            </div>
          ))}
          
          <button type="button" onClick={addAllergy} style={btnAddStyle}>
            <Plus size={18} /> Add Allergy
          </button>
        </div>

        {/* Section 3: Chronic Conditions */}
        <div style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#E0AA3E', marginBottom: '1.5rem' }}>
            <Heart size={20} />
            <h3 style={{ fontSize: '1.125rem', fontWeight: '600', margin: 0 }}>Chronic Conditions</h3>
          </div>
          
          {chronicConditions.length === 0 && <p style={{ color: 'var(--text-dim, #737373)', fontSize: '0.9rem', fontStyle: 'italic' }}>No chronic conditions added.</p>}
          
          {chronicConditions.map((condition, index) => (
            <div key={index} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', marginBottom: '1rem', backgroundColor: 'var(--bg-input, #1A1A1A)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border, #262626)' }}>
              <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={labelStyle}>Condition</label>
                  <input type="text" style={inputStyle} placeholder="e.g. Asthma" value={condition.conditionName} onChange={(e) => updateCondition(index, 'conditionName', e.target.value)} required />
                </div>
                <div>
                  <label style={labelStyle}>Diagnosed Date (Optional)</label>
                  <input type="date" style={inputStyle} value={condition.diagnosedDate} onChange={(e) => updateCondition(index, 'diagnosedDate', e.target.value)} />
                </div>
              </div>
              <button type="button" onClick={() => removeCondition(index)} style={{ background: 'none', border: 'none', color: 'var(--text-muted, #A3A3A3)', cursor: 'pointer', padding: '0.5rem', marginTop: '1.2rem' }}>
                <X size={20} />
              </button>
            </div>
          ))}
          
          <button type="button" onClick={addCondition} style={btnAddStyle}>
            <Plus size={18} /> Add Condition
          </button>
        </div>

        {/* Section 4: Current Medications */}
        <div style={sectionStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#E0AA3E', marginBottom: '1.5rem' }}>
            <Pill size={20} />
            <h3 style={{ fontSize: '1.125rem', fontWeight: '600', margin: 0 }}>Current Medications</h3>
          </div>
          
          {medications.length === 0 && <p style={{ color: 'var(--text-dim, #737373)', fontSize: '0.9rem', fontStyle: 'italic' }}>No medications added.</p>}
          
          {medications.map((med, index) => (
            <div key={index} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-start', marginBottom: '1rem', backgroundColor: 'var(--bg-input, #1A1A1A)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border, #262626)' }}>
              <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={labelStyle}>Drug Name</label>
                  <input type="text" style={inputStyle} placeholder="e.g. Lisinopril" value={med.drugName} onChange={(e) => updateMedication(index, 'drugName', e.target.value)} required />
                </div>
                <div>
                  <label style={labelStyle}>Dosage</label>
                  <input type="text" style={inputStyle} placeholder="e.g. 10mg" value={med.dosage} onChange={(e) => updateMedication(index, 'dosage', e.target.value)} required />
                </div>
                <div>
                  <label style={labelStyle}>Frequency</label>
                  <input type="text" style={inputStyle} placeholder="e.g. Once daily" value={med.frequency} onChange={(e) => updateMedication(index, 'frequency', e.target.value)} required />
                </div>
              </div>
              <button type="button" onClick={() => removeMedication(index)} style={{ background: 'none', border: 'none', color: 'var(--text-muted, #A3A3A3)', cursor: 'pointer', padding: '0.5rem', marginTop: '1.2rem' }}>
                <X size={20} />
              </button>
            </div>
          ))}
          
          <button type="button" onClick={addMedication} style={btnAddStyle}>
            <Plus size={18} /> Add Medication
          </button>
        </div>

        {/* Submit */}
        <div style={{ padding: '2rem' }}>
          <button 
            type="submit" 
            style={{ ...btnGoldStyle, opacity: isSubmitting ? 0.7 : 1 }} 
            disabled={isSubmitting}
          >
            {isSubmitting ? <Loader2 className="animate-spin" size={20} /> : <Check size={20} />}
            {isSubmitting ? 'Submitting...' : 'Submit Form'}
          </button>
        </div>

      </form>
    </div>
  );
};

export default IntakeFormPage;
