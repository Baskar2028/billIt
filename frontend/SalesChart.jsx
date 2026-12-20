import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
export default function SalesChart({ chart, compact }) {
  return compact ? (
    <ResponsiveContainer width="100%" height={152}>
      <BarChart data={chart} margin={{ left: -15, right: 2 }}>
        <CartesianGrid vertical={false} stroke="#e6edf4" />
        <XAxis
          dataKey="day"
          fontSize={10}
          tickFormatter={(v) => v.slice(-2)}
          axisLine={false}
          tickLine={false}
        />
        <YAxis
          width={58}
          fontSize={10}
          tickFormatter={(v) =>
            v.toLocaleString("en-IN", { notation: "compact" })
          }
          axisLine={false}
          tickLine={false}
        />
        <Tooltip />
        <Bar dataKey="Sales" fill="#08adc6" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  ) : (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={chart}>
        <CartesianGrid vertical={false} stroke="#e1eaf2" />
        <XAxis dataKey="day" fontSize={12} />
        <YAxis fontSize={11} />
        <Tooltip />
        <Bar dataKey="Sales" fill="#13b9d0" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
