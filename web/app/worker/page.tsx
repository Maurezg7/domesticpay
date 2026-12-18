import type { Metadata } from "next";
import { WorkerApp } from "./WorkerApp";

export const metadata: Metadata = {
  title: "My DomesticPay — Worker app",
};

export default function WorkerPage() {
  return <WorkerApp />;
}
