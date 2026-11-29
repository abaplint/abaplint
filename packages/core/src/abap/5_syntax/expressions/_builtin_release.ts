import {IMethodDefinition} from "../../types/_method_definition";
import {releaseAtLeast, releaseText} from "../../../version";
import {BuiltInMethod} from "../_builtin";
import {SyntaxInput} from "../_syntax_input";

// a built-in function newer than the configured release does not exist, the system reports the call as an error
export function builtinReleaseMessage(method: IMethodDefinition | undefined, name: string | undefined,
                                      input: SyntaxInput): string | undefined {
  if (!(method instanceof BuiltInMethod) || input.scope.getOpenABAP()) {
    return undefined;
  }
  const required = method.getRelease();
  if (required === undefined || releaseAtLeast(input.scope.getRelease(), required)) {
    return undefined;
  }
  return `${(name ?? method.getName()).toLowerCase()}( ) requires ${releaseText(required)}`;
}
