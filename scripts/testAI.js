
import "dotenv/config";
import aiService from "../services/aiService.js";

const testAI = async () => {
  try {
    console.log("Testing Groq AI connection...\n");

    const result = await aiService.analyzeTicket({
      subject: "Unable to log in to my account",
      description:
        "I have been trying to log in since yesterday. " +
        "The application keeps showing an invalid credentials error, " +
        "even though I am entering the correct password. " +
        "Please help me resolve this issue.",
    });

    console.log("AI connection successful!");
    console.log("\nTicket Analysis:");
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("\nAI connection test failed:");
    console.error(error.message);
    process.exitCode = 1;
  }
};

await testAI();
