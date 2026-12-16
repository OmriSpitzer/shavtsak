import type { ReactNode } from 'react'
import { SectionBackground } from './'

const SectionMain = ({ children, fill = true, dense = false }: { children: ReactNode, fill?: boolean, dense?: boolean }) => {
  return (
    <SectionBackground fill={fill} dense={dense}>
      {children}
    </SectionBackground>
  )
}

export default SectionMain
