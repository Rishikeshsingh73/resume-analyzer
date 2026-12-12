import React, { createContext, useContext, useState, useEffect } from 'react';
import { authAPI } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('candidate_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    const checkAuth = async () => {
      const storedToken = localStorage.getItem('token');
      if (storedToken) {
        try {
          const data = await authAPI.getMe();
          if (data.user) {
            setUser(data.user);
            localStorage.setItem('candidate_user', JSON.stringify(data.user));
          }
        } catch (err) {
          console.warn('Session check warning:', err.message);
          if (err.status === 401) {
            localStorage.removeItem('token');
            localStorage.removeItem('candidate_user');
            setToken(null);
            setUser(null);
          } else if (err.status === 503) {
            setAuthError(err.message);
          }
        }
      }
      setLoading(false);
    };

    checkAuth();
  }, []);

  const login = async (email, password) => {
    setAuthError(null);
    try {
      const data = await authAPI.login(email, password);
      localStorage.setItem('token', data.token);
      localStorage.setItem('candidate_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  const sendRegistrationOtp = async (userData) => {
    setAuthError(null);
    try {
      return await authAPI.sendRegistrationOtp({
        role: 'candidate',
        ...userData
      });
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  const resendRegistrationOtp = async (email) => {
    setAuthError(null);
    try {
      return await authAPI.resendRegistrationOtp(email);
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  const verifyRegistrationOtp = async (email, otp) => {
    setAuthError(null);
    try {
      const data = await authAPI.verifyRegistrationOtp(email, otp);
      localStorage.setItem('token', data.token);
      localStorage.setItem('candidate_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  const register = async (userData) => {
    setAuthError(null);
    try {
      const data = await authAPI.register({
        role: 'candidate',
        ...userData
      });
      localStorage.setItem('token', data.token);
      localStorage.setItem('candidate_user', JSON.stringify(data.user));
      setToken(data.token);
      setUser(data.user);
      return data.user;
    } catch (err) {
      setAuthError(err.message);
      throw err;
    }
  };

  const loginAsDemoCandidate = async () => {
    setAuthError(null);
    const demoEmail = 'candidate@example.com';
    const demoPassword = 'Password123!';

    try {
      return await login(demoEmail, demoPassword);
    } catch (loginErr) {
      try {
        return await register({
          name: 'Alex Sharma',
          email: demoEmail,
          password: demoPassword,
          role: 'candidate',
          phone: '+91 9123456780',
          bio: 'Full Stack & AI Enthusiast with a passion for building scalable web apps.'
        });
      } catch (regErr) {
        const randomEmail = `demo_candidate_${Date.now()}@example.com`;
        return await register({
          name: 'Alex Sharma',
          email: randomEmail,
          password: demoPassword,
          role: 'candidate',
          phone: '+91 9123456780',
          bio: 'Full Stack & AI Enthusiast with a passion for building scalable web apps.'
        });
      }
    }
  };

  const loginAsDemoRecruiter = async () => {
    setAuthError(null);
    const demoEmail = 'recruiter@techcorp.com';
    const demoPassword = 'Password123!';

    try {
      return await login(demoEmail, demoPassword);
    } catch (loginErr) {
      try {
        return await register({
          name: 'Sarah Jenkins',
          email: demoEmail,
          password: demoPassword,
          role: 'recruiter',
          companyName: 'TechCorp Solutions',
          phone: '+1 555-0199',
          bio: 'Head of Talent Acquisition & Technical Recruitment.'
        });
      } catch (regErr) {
        const randomEmail = `demo_recruiter_${Date.now()}@techcorp.com`;
        return await register({
          name: 'Sarah Jenkins',
          email: randomEmail,
          password: demoPassword,
          role: 'recruiter',
          companyName: 'TechCorp Solutions',
          phone: '+1 555-0199',
          bio: 'Head of Talent Acquisition & Technical Recruitment.'
        });
      }
    }
  };

  const switchRole = (newRole) => {
    if (user) {
      const updatedUser = { ...user, role: newRole };
      setUser(updatedUser);
      localStorage.setItem('candidate_user', JSON.stringify(updatedUser));
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('candidate_user');
    setToken(null);
    setUser(null);
    setAuthError(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        token,
        loading,
        authError,
        login,
        register,
        sendRegistrationOtp,
        resendRegistrationOtp,
        verifyRegistrationOtp,
        loginAsDemoCandidate,
        loginAsDemoRecruiter,
        switchRole,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
