<template>
  <div class="flex h-full flex-col items-center p-2">
    <div class="mb-4 flex flex-col items-center p-2">
      <img class="h-12 w-12" src="/images/jeweler.png" />
      <p class="text-base">Exiled Exchange 2 TH</p>
      <p class="">{{ t("app.version", [version]) }}</p>
      <div class="flex gap-2">
        <a
          class="border-b"
          href="https://github.com/totowolf2/exiled-exchange-2-th-patch/releases"
          target="_blank"
          >{{ t("app.release_notes") }}</a
        >
        <a
          class="border-b"
          href="https://github.com/totowolf2/exiled-exchange-2-th-patch/issues"
          target="_blank"
          >{{ t("app.report_bug") }}</a
        >
      </div>
    </div>
    <div class="mt-auto py-8 text-center">
      <p>
        {{ t("app.contact_me") }} <br /><span
          class="select-all font-sans text-gray-500"
          >&lt;@340233612064718851&gt;</span
        >
      </p>
      <ul class="flex gap-4">
        <li>
          <img class="inline rounded" src="/images/dc_reddit.png" />
          <a
            class="border-b"
            href="https://old.reddit.com/r/pathofexile2"
            target="_blank"
            >r/pathofexile</a
          >
        </li>
        <li>
          <img class="inline rounded" src="/images/discord.png" />
          <a
            class="border-b"
            href="https://discord.gg/pathofexile"
            target="_blank"
            >pathofexile</a
          >
        </li>
      </ul>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from "vue";
import { useI18n } from "vue-i18n";
import { Host } from "@/web/background/IPC";

export default defineComponent({
  name: "settings.about",
  inheritAttrs: false,
  setup() {
    const { t } = useI18n();
    return { t, version: Host.version };
  },
});
</script>
