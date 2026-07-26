import { createBrowserRouter } from "react-router";
import RootLayout from "./components/layout/RootLayout";
import Home from "./pages/Home";
import Recommendations from "./pages/Recommendations";
import Detail from "./pages/Detail";
import Compare from "./pages/Compare";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Saved from "./pages/Saved";
import Marketing from "./pages/Marketing";
import Tourism from "./pages/Tourism";

export const router = createBrowserRouter([
  {
    path: "/",
    Component: RootLayout,
    children: [
      { index: true, Component: Home },
      { path: "recommendations", Component: Recommendations },
      { path: "detail/:id", Component: Detail },
      { path: "saved", Component: Saved },
      { path: "compare", Component: Compare },
      { path: "marketing", Component: Marketing },
      { path: "tourism", Component: Tourism },
      { path: "login", Component: Login },
      { path: "register", Component: Register },
    ],
  },
]);
