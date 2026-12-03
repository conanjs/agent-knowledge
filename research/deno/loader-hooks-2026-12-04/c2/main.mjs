import config from "virtual:config";
import words from "./words.txt" with { type: "json" };
console.log("config:", JSON.stringify(config));
console.log("words:", JSON.stringify(words));
