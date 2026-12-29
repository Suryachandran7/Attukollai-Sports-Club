import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, Float, PresentationControls, useGLTF } from '@react-three/drei'

function LogoModel({ interactive, reduceMotion, onLoaded }) {
  const { scene } = useGLTF('/models/atk-fc-logo.glb')

  useEffect(() => {
    onLoaded()
  }, [onLoaded])

  return (
    <PresentationControls
      enabled={interactive}
      global={false}
      cursor={interactive}
      snap={{ mass: 2, tension: 180 }}
      rotation={[0.08, -0.3, 0]}
      polar={[0, 0]}
      azimuth={[-0.32, 0.32]}
    >
      <Float
        speed={reduceMotion ? 0 : 0.65}
        rotationIntensity={reduceMotion ? 0 : 0.035}
        floatIntensity={reduceMotion ? 0 : 0.08}
      >
        <primitive object={scene} scale={[1, 1, 3]} />
      </Float>
    </PresentationControls>
  )
}

export default function Crest3D({ reduceMotion }) {
  const stageRef = useRef(null)
  const [active, setActive] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [interactive, setInteractive] = useState(false)
  const markLoaded = useCallback(() => setLoaded(true), [])

  useEffect(() => {
    const media = window.matchMedia('(max-width: 680px)')
    const update = () => setInteractive(!media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined

    const observer = new IntersectionObserver(
      ([entry]) => setActive(entry.isIntersecting),
      { threshold: 0.01 },
    )
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={`crest-3d-stage ${interactive ? '' : 'is-static'}`} ref={stageRef} aria-label="ATK FC raised 3D logo">
      {!loaded && <img className="crest-3d-fallback" src="/images/atk-fc-logo.png" alt="ATK FC logo" />}
      <Canvas
        className={`hero-3d-canvas ${interactive ? '' : 'is-static'}`}
        flat
        camera={{ position: [0, 0, 3.5], fov: 34 }}
        dpr={[1, 2]}
        frameloop={active ? 'always' : 'never'}
        gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
        fallback={<img className="crest-3d-fallback" src="/images/atk-fc-logo.png" alt="ATK FC logo" />}
      >
        <ambientLight intensity={1.6} />
        <directionalLight position={[-3, 5, 5]} intensity={1.8} />
        <Suspense fallback={null}>
          <LogoModel
            interactive={interactive}
            reduceMotion={reduceMotion}
            onLoaded={markLoaded}
          />
          <ContactShadows
            position={[0, -1.05, 0]}
            opacity={0.3}
            scale={2.6}
            blur={3}
            far={2.5}
            color="#000000"
            frames={1}
          />
        </Suspense>
      </Canvas>
    </div>
  )
}
