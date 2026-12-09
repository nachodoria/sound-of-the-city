import { App, Tags } from "aws-cdk-lib";
import { WorldDataStack } from "../lib/world-data-stack";

const app = new App();
const stack = new WorldDataStack(app, "SoundOfTheCityWorldData", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: "us-east-1" },
  description: "Sound of the City: hourly world data job (Lambda + EventBridge Scheduler + S3)",
});
Tags.of(stack).add("project", "sound-of-the-city");
