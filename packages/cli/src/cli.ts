import { Command } from 'commander'
import { runInit } from './commands/init.js'
import { runDev } from './commands/dev.js'
import { runLoop } from './commands/loop.js'
import { runLogs } from './commands/logs.js'

export function createCLI(): Command {
  const program = new Command()

  program
    .name('new-wai')
    .description('Configure AI-driven development environments for any project')
    .version('0.0.1')

  program
    .command('init')
    .description('Initialize a new AI-driven project')
    .option('-n, --name <name>', 'Project name')
    .option('-d, --description <desc>', 'Project description')
    .option('--language <lang>', 'Programming language (e.g. typescript)')
    .option('--framework <fw>', 'Framework (express, react, nextjs, none)')
    .option('--test-runner <runner>', 'Test runner (e.g. vitest)')
    .option('--git-provider <provider>', 'Git provider (e.g. github)')
    .option('--pm-provider <provider>', 'PM provider (e.g. github-projects)')
    .option('--enable-refiner', 'Enable Refiner agent')
    .option('--no-refiner', 'Disable Refiner agent')
    .option('--enable-developer', 'Enable Developer agent')
    .option('--no-developer', 'Disable Developer agent')
    .option('-m, --model <model>', 'AI model (e.g. gemini-2.5-flash)')
    .option('--api-key <key>', 'Gemini API key')
    .option('--tdd', 'Follow TDD (write failing test first)')
    .option('--no-tdd', 'Skip TDD workflow')
    .option('--install-skills', 'Install AI skills for your stack via autoskills')
    .option('--no-install-skills', 'Skip skill installation')
    .option('--local-provider <provider>', 'CLI used by `nw dev` (gemini|claude)')
    .action(async (opts) => {
      try {
        await runInit(process.cwd(), {
          name: opts.name,
          description: opts.description,
          language: opts.language,
          framework: opts.framework,
          testRunner: opts.testRunner,
          gitProvider: opts.gitProvider,
          pmProvider: opts.pmProvider,
          enableRefiner: opts.enableRefiner ?? (opts.refiner === false ? false : undefined),
          enableDeveloper: opts.enableDeveloper ?? (opts.developer === false ? false : undefined),
          model: opts.model,
          apiKey: opts.apiKey,
          tdd: opts.tdd,
          installSkills: opts.installSkills,
          localProvider: opts.localProvider,
        })
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`)
        process.exit(1)
      }
    })

  program
    .command('dev')
    .description('Watch for ready issues and develop them using Gemini CLI')
    .action(async () => {
      try {
        await runDev()
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`)
        process.exit(1)
      }
    })

  program
    .command('loop')
    .description('Autonomous cycle: plan → refine → develop → merge → repeat')
    .option('--max <n>', 'Maximum iterations before stopping', '3')
    .option('--auto-approve', 'Skip manual confirmation of proposed issues')
    .option('--planner-provider <provider>', 'CLI used by Planner (gemini|claude)', 'gemini')
    .option('--planner-model <model>', 'Model for the Planner CLI')
    .option('--refiner-provider <provider>', 'CLI used by local Refiner (gemini|claude)', 'claude')
    .option('--refiner-model <model>', 'Model for the Refiner CLI')
    .option('--max-rework <n>', 'Maximum rework attempts per PR before pausing (default 2)', '2')
    .action(async (opts) => {
      try {
        await runLoop(process.cwd(), {
          max: parseInt(opts.max),
          autoApprove: opts.autoApprove === true,
          plannerProvider: opts.plannerProvider,
          plannerModel: opts.plannerModel,
          refinerProvider: opts.refinerProvider,
          refinerModel: opts.refinerModel,
          maxRework: parseInt(opts.maxRework),
        })
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`)
        process.exit(1)
      }
    })

  program
    .command('logs')
    .description('Show recent agent-loop runs recorded under .nw/runs.jsonl')
    .option('--run <id>', 'Print the full JSON detail of a single run')
    .option('--limit <n>', 'How many recent runs to show (default 10)')
    .action((opts) => {
      try {
        runLogs(process.cwd(), {
          run: opts.run,
          limit: opts.limit ? parseInt(opts.limit) : undefined,
        })
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`)
        process.exit(1)
      }
    })

  return program
}
