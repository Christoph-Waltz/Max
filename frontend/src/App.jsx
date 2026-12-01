import { lazy, Suspense } from "react";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import './index.css';
import Home from "./pages/Home";
import Models from "./pages/Models";
import Scenes from "./pages/Scenes";
import Scene from "./pages/Scene";
import Model from "./pages/Model";
import Gallery from "./pages/Gallery";
import Album from "./pages/Album";
import Twitter from "./pages/Twitter";
import ScrollToTop from "./components/ScrollToTop";
import { ModalProvider } from "./contexts/ModelContext";

// the editor (and its libraries) is only downloaded when /novel is opened
const Novel = lazy(() => import("./pages/Novel"));

function App() {
  return (
    <ModalProvider>
      <Router>
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/model/:name" element={<Model />} />
          <Route path="/scene/:id" element={<Scene />} />
          <Route path="/models" element={<Models />} />
          <Route path="/scenes" element={<Scenes />} />
          <Route path="/gallery" element={<Gallery />} />
          <Route path="/gallery/:albumSlug" element={<Album />} />
          <Route path="/twitter" element={<Twitter />} />
          <Route path="/novel" element={<Suspense fallback={null}><Novel /></Suspense>} />
        </Routes>
      </Router>
    </ModalProvider>
  );
}

export default App;