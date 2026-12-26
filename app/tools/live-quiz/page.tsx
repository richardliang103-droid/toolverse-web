import type { Metadata } from "next";
import Quiz from "./quiz";
import "./quiz.css";

export const metadata: Metadata = {
  title: "現場互動問答",
  description: "手機掃碼參賽，搭配投影舞台、限時作答、即時統計與排行榜。",
};

export default function LiveQuizPage() {
  return <Quiz />;
}
