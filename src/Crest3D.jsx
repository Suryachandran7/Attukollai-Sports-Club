import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bounds, ContactShadows, Float, PresentationControls, useGLTF } from '@react-three/drei'

function LogoModel({ interactive, reduceMotion, onLoaded }) {
  const { scene } = useGLTF('/models/atk-fc-logo.glb')
  const invalidate = useThree((state) => state.invalidate)
  const modelRef = useRef(null)
  const elapsed = useRef(0)

  useFrame((_, delta) => {
    if (reduceMotion || !modelRef.current) return
    elapsed.current += delta
    const time = elapsed.current
    modelRef.current.rotation.y = Math.sin(time * 0.42) * 0.16
    modelRef.current.rotation.x = Math.sin(time * 0.6) * 0.035
    modelRef.current.position.y = Math.sin(time * 0.7) * 0.035
  })

  useEffect(() => {
    invalidate()
    onLoaded()
  }, [invalidate, onLoaded])

  return (
    <PresentationControls
      enabled={interactive}
      global={false}
      cursor={interactive}
      snap={0.35}
      rotation={[0.08, -0.3, 0]}
      polar={[0, 0]}
      azimuth={[-0.14, 0.14]}
      speed={0.5}
    >
      <Float
        speed={reduceMotion ? 0 : 0.8}
        rotationIntensity={reduceMotion ? 0 : 0.025}
        floatIntensity={reduceMotion ? 0 : 0.12}
      >
        <group ref={modelRef}>
          <primitive object={scene} scale={[1, 1, 3]} />
        </group>
      </Float>
    </PresentationControls>
  )
}

export default function Crest3D({ reduceMotion }) {
  const stageRef = useRef(null)
  const [active, setActive] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [interactive, setInteractive] = useState(false)
  const [canvasElement, setCanvasElement] = useState(null)
  const [webglLost, setWebglLost] = useState(false)
  const markLoaded = useCallback(() => setLoaded(true), [])
  const handleCanvasCreated = useCallback(({ gl }) => setCanvasElement(gl.domElement), [])

  useEffect(() => {
    if (!canvasElement) return undefined

    const handleContextLost = (event) => {
      event.preventDefault()
      setWebglLost(true)
    }
    const handleContextRestored = () => setWebglLost(false)

    canvasElement.addEventListener('webglcontextlost', handleContextLost)
    canvasElement.addEventListener('webglcontextrestored', handleContextRestored)
    return () => {
      canvasElement.removeEventListener('webglcontextlost', handleContextLost)
      canvasElement.removeEventListener('webglcontextrestored', handleContextRestored)
    }
  }, [canvasElement])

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
      <img
        className={`crest-3d-fallback ${loaded && !webglLost ? 'is-hidden' : ''}`}
        src="/images/atk-fc-logo.png"
        alt=""
        aria-hidden="true"
      />
      <Canvas
        className={`hero-3d-canvas ${interactive ? '' : 'is-static'} ${webglLost ? 'is-webgl-lost' : ''}`}
        flat
        camera={{ position: [0, 0, 3.5], fov: 34 }}
        dpr={[1, 2]}
        frameloop={active ? 'always' : 'never'}
        gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
        onCreated={handleCanvasCreated}
        fallback={<img className="crest-3d-fallback" src="/images/atk-fc-logo.png" alt="ATK FC logo" />}
      >
        <ambientLight intensity={1.6} />
        <directionalLight position={[-3, 5, 5]} intensity={1.8} />
        <Suspense fallback={null}>
          <Bounds fit observe margin={1.1}>
            <LogoModel
              interactive={interactive}
              reduceMotion={reduceMotion}
              onLoaded={markLoaded}
            />
          </Bounds>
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
