import React from 'react';
import { AppWindow, Sliders, Maximize2, X } from 'lucide-react';

interface Props {
  onClose: () => void;
}

export const OnboardingModal: React.FC<Props> = ({ onClose }) => {
  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      zIndex: 200,
      background: 'rgba(0,0,0,0.75)',
      backdropFilter: 'blur(12px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      animation: 'fade-in 0.25s ease',
    }}>
      <div style={{
        background: 'linear-gradient(145deg, #0D1120, #0A0D18)',
        border: '1px solid rgba(0,207,255,0.2)',
        borderRadius: 24,
        padding: '40px 44px',
        maxWidth: 480,
        width: '90%',
        boxShadow: '0 40px 100px rgba(0,0,0,0.7), 0 0 80px rgba(0,207,255,0.05)',
        position: 'relative',
      }}>
        {/* Close */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 18,
            right: 18,
            width: 32,
            height: 32,
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.08)',
            background: 'rgba(255,255,255,0.04)',
            color: 'rgba(255,255,255,0.4)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={14} />
        </button>

        {/* Brand mark */}
        <div style={{ marginBottom: 28 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 10,
              background: 'linear-gradient(135deg, rgba(0,207,255,0.25), rgba(0,80,255,0.15))',
              border: '1px solid rgba(0,207,255,0.3)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 18,
            }}>🔊</div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>Welcome to OpenBass</div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 1 }}>Here's how to get started</div>
            </div>
          </div>
        </div>

        {/* Steps */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {/* Step 1 */}
          <Step
            num="1"
            icon={<AppWindow size={16} />}
            title="Select your apps"
            color="var(--cyan)"
          >
            Head to <strong style={{ color: '#fff' }}>App Booster</strong> in the sidebar. Toggle on the apps you want OpenBass to apply to — like Spotify or Chrome. Apps left bypassed are unaffected.
          </Step>

          {/* Step 2 */}
          <Step
            num="2"
            icon={<Sliders size={16} />}
            title="Control from the home screen"
            color="#a78bfa"
          >
            The <strong style={{ color: '#fff' }}>Master Boost Level</strong> on the home tab controls all enabled apps together. Each app follows this level unless you set a custom amount in App Booster. Earbreak mode works across all enabled apps too.
          </Step>

          {/* Step 3 */}
          <Step
            num="3"
            icon={<Maximize2 size={16} />}
            title="Immersive visualizer"
            color="#34d399"
          >
            Tap the expand icon in the top right to enter fullscreen speaker visualizer mode. Click anywhere to exit.
          </Step>
        </div>

        {/* Note */}
        <div style={{
          marginTop: 28,
          padding: '12px 16px',
          background: 'rgba(255,159,10,0.06)',
          border: '1px solid rgba(255,159,10,0.2)',
          borderRadius: 12,
          fontSize: 11,
          color: 'rgba(255,159,10,0.75)',
          lineHeight: 1.6,
        }}>
          <strong style={{ color: 'rgba(255,159,10,0.95)' }}>Note:</strong> OpenBass adjusts the volume output level for each app session. For bass EQ and DSP effects, audio needs to be routed through the engine — use the test beat on the home screen to hear the DSP in action.
        </div>

        {/* CTA */}
        <button
          onClick={onClose}
          style={{
            marginTop: 24,
            width: '100%',
            padding: '14px 0',
            borderRadius: 14,
            border: 'none',
            background: 'linear-gradient(135deg, rgba(0,207,255,0.9), rgba(0,120,255,0.85))',
            color: '#000',
            fontWeight: 800,
            fontSize: 14,
            cursor: 'pointer',
            letterSpacing: 0.3,
            fontFamily: 'var(--font)',
            transition: 'opacity 0.15s',
          }}
          onMouseEnter={e => (e.currentTarget.style.opacity = '0.85')}
          onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
        >
          Got it — Let's Go
        </button>
      </div>
    </div>
  );
};

function Step({ num, icon, title, color, children }: {
  num: string;
  icon: React.ReactNode;
  title: string;
  color: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', gap: 16 }}>
      <div style={{
        width: 38,
        height: 38,
        borderRadius: 10,
        background: `${color}18`,
        border: `1px solid ${color}40`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color,
        flexShrink: 0,
        fontSize: 12,
        fontWeight: 700,
        fontFamily: 'var(--mono)',
      }}>
        {icon || num}
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', lineHeight: 1.6 }}>{children}</div>
      </div>
    </div>
  );
}
