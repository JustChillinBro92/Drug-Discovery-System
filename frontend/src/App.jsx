import { Navigate, Outlet, Route, Routes } from "react-router-dom";

import Navbar from "./components/Navbar/Navbar";
import Sidebar from "./components/Sidebar/Sidebar";
import Sessionbar from "./components/Sessionbar/Sessionbar";
import Footer from "./components/Footer/Footer";
import RequireAuth from "./components/RequireAuth";

import Home from "./pages/Home/Home";
import Assistant from "./pages/Assisstant/Assistant";
import CompoundAnalysis from "./pages/Compound Analysis/CompoundAnalysis";
import SimilarityAnalysis from "./pages/Similarity Analysis/SimilarityAnalysis";
import LiteratureRetrieval from "./pages/Literature Retrieval/LiteratureRetrieval";

import RecentCompunds from "./pages/Recents/Recent Compounds/RecentCompunds";
import RecentSimilarity from "./pages/Recents/Recent Similarity/RecentSimilarity";
import RecentLiterature from "./pages/Recents/Recent Literature/RecentLiterature";
import Auth from "./pages/Auth/Auth";

import "./index.css";

const ApplicationLayout = () => (
  <div className="page">
    <div className="app">
      <Sidebar />
      <div className="app-content">
        <Navbar />
        <div className="page-content">
          <Outlet />
        </div>
      </div>
      <Sessionbar />
    </div>
    <Footer />
  </div>
);

const App = () => (
  <Routes>
    <Route path="/login" element={<Auth />} />
    <Route element={<RequireAuth />}>
      <Route element={<ApplicationLayout />}>
        <Route index element={<Home />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="compound-analysis" element={<CompoundAnalysis />} />
        <Route path="similrity-analysis" element={<SimilarityAnalysis />} />
        <Route path="similarity-analysis" element={<SimilarityAnalysis />} />
        <Route path="literature-retrieval" element={<LiteratureRetrieval />} />
        <Route path="recent-compounds" element={<RecentCompunds />} />
        <Route path="recent-similarity" element={<RecentSimilarity />} />
        <Route path="recent-literature" element={<RecentLiterature />} />
      </Route>
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

export default App;
