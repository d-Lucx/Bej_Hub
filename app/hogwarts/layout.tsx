import '@fontsource-variable/cinzel';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource-variable/jetbrains-mono';
import './hogwarts.css';
import './hogwarts-visuals.css';
import './hogwarts-castle-office.css';
export const metadata={title:'Hogwarts · Bej Hub',description:'Your private planning office. Local work, clear decisions.'};
export default function Layout({children}:{children:React.ReactNode}) {return <div className="hw">{children}</div>;}
