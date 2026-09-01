import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import './index.css';
import Home from "./pages/Home";
import Models from "./pages/Models";
import Scenes from "./pages/Scenes";
import Scene from "./pages/Scene";
import Model from "./pages/Model";
import Gallery from "./pages/Gallery";
import Album from "./pages/Album";
import ScrollToTop from "./components/ScrollToTop";
import { ModalProvider } from "./contexts/ModelContext";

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
        </Routes>
      </Router>
    </ModalProvider>
  );
}

export default App;