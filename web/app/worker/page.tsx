import type { Metadata } from "next";
import { WorkerApp } from "./WorkerApp";

export const metadata: Metadata = {
  title: "Mi DomesticPay — App de la trabajadora",
};

export default function WorkerPage() {
  return <WorkerApp />;
}
