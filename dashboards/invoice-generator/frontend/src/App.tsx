import { Route, Routes } from "react-router-dom";
import InvoiceApp from "./pages/InvoiceApp";

export default function App() {
  return (
    <Routes>
      <Route path="*" element={<InvoiceApp />} />
    </Routes>
  );
}
