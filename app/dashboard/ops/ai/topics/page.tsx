"use client"

import { OpsAiTopics } from "@/components/dashboard/ops/ops-ai-topics"
import { OpsAiTabs } from "@/components/dashboard/ops/ops-ai-tabs"
import { OpsTabs } from "@/components/dashboard/ops/ops-tabs"

export default function OpsAiTopicsPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-serif">營運</h1>
      <OpsTabs />
      <OpsAiTabs />
      <OpsAiTopics />
    </section>
  )
}
