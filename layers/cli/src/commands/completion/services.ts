import type { CompletionShell } from './schemas.js';

const BASH_COMPLETION = `# bash completion for commandercli
_commandercli_completions() {
  local cur prev
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"

  if [[ \${COMP_CWORD} -eq 1 ]]; then
    COMPREPLY=( $(compgen -W "example completion --json --yes --no-input --verbose --quiet --config --help --version" -- "\${cur}") )
    return 0
  fi

  case "\${COMP_WORDS[1]}" in
    example)
      COMPREPLY=( $(compgen -W "--count --dry-run --json --yes --no-input --verbose --quiet --config --help" -- "\${cur}") )
      ;;
    completion)
      COMPREPLY=( $(compgen -W "bash zsh fish powershell --help" -- "\${cur}") )
      ;;
  esac
}
complete -F _commandercli_completions commandercli
`;

const ZSH_COMPLETION = `#compdef commandercli
_commandercli() {
  local -a commands
  commands=(
    'example:Run an example command'
    'completion:Generate shell completion script'
  )

  _arguments -C \\
    '--json[Output JSON]' \\
    '--yes[Assume yes for prompts]' \\
    '--no-input[Disable interactive prompts]' \\
    '--verbose[Enable verbose logs]' \\
    '--quiet[Suppress non-error output]' \\
    '--config[Path to config file]:file:_files' \\
    '--help[Show help]' \\
    '--version[Show version]' \\
    '1: :->cmds' \\
    '*::arg:->args'

  case "$state" in
    cmds)
      _describe 'command' commands
      ;;
    args)
      case $line[1] in
        completion)
          _values 'shell' bash zsh fish powershell
          ;;
        example)
          _arguments '--count[Number of items]:number:' '--dry-run[Simulate execution]'
          ;;
      esac
      ;;
  esac
}
_commandercli "$@"
`;

const FISH_COMPLETION = `# fish completion for commandercli
complete -c commandercli -f
complete -c commandercli -n "__fish_use_subcommand" -a "example" -d "Run an example command"
complete -c commandercli -n "__fish_use_subcommand" -a "completion" -d "Generate shell completion script"
complete -c commandercli -l json -d "Output JSON"
complete -c commandercli -l yes -d "Assume yes for prompts"
complete -c commandercli -l no-input -d "Disable interactive prompts"
complete -c commandercli -l verbose -d "Enable verbose logs"
complete -c commandercli -l quiet -d "Suppress non-error output"
complete -c commandercli -l config -r -d "Path to config file"
complete -c commandercli -n "__fish_seen_subcommand_from completion" -a "bash zsh fish powershell"
complete -c commandercli -n "__fish_seen_subcommand_from example" -l count -r -d "Number of items"
complete -c commandercli -n "__fish_seen_subcommand_from example" -l dry-run -d "Simulate execution"
`;

const POWERSHELL_COMPLETION = `# PowerShell completion for commandercli
Register-ArgumentCompleter -Native -CommandName commandercli -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)
  $tokens = $commandAst.CommandElements | ForEach-Object { $_.ToString() }
  $commands = @('example', 'completion')
  $globalFlags = @('--json', '--yes', '--no-input', '--verbose', '--quiet', '--config', '--help', '--version')

  if ($tokens.Count -le 2) {
    $candidates = $commands + $globalFlags
  } elseif ($tokens[1] -eq 'completion') {
    $candidates = @('bash', 'zsh', 'fish', 'powershell', '--help')
  } elseif ($tokens[1] -eq 'example') {
    $candidates = @('--count', '--dry-run') + $globalFlags
  } else {
    $candidates = $globalFlags
  }

  $candidates | Where-Object { $_ -like "$wordToComplete*" } | ForEach-Object {
    [System.Management.Automation.CompletionResult]::new($_, $_, 'ParameterValue', $_)
  }
}
`;

export function generateCompletionScript(shell: CompletionShell): string {
  switch (shell) {
    case 'bash':
      return BASH_COMPLETION;
    case 'zsh':
      return ZSH_COMPLETION;
    case 'fish':
      return FISH_COMPLETION;
    case 'powershell':
      return POWERSHELL_COMPLETION;
  }
}
