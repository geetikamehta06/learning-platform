/**
 * In-worker Python AST idiom checks.
 * Source of truth: lib/exec/ast-check.py — vitest asserts these stay in sync.
 */
export const AST_CHECK_SRC = `import ast
import json


class IdiomVisitor(ast.NodeVisitor):
    def __init__(self):
        self.findings = []
        self.approaches = set()
        self._loop_depth = 0

    def visit_Call(self, node):
        func = node.func
        # range(len(x))
        if isinstance(func, ast.Name) and func.id == "range" and node.args:
            inner = node.args[0]
            if isinstance(inner, ast.Call) and isinstance(inner.func, ast.Name) and inner.func.id == "len":
                self.findings.append(
                    "range(len(...)) — iterate the iterable directly, or use enumerate()"
                )
        # list.pop(0)
        if isinstance(func, ast.Attribute) and func.attr == "pop":
            for arg in node.args:
                if isinstance(arg, ast.Constant) and arg.value == 0:
                    self.findings.append(
                        "list.pop(0) is O(n) — use collections.deque.popleft()"
                    )
        # dict() constructor → hash-map approach
        if isinstance(func, ast.Name) and func.id == "dict":
            self.approaches.add("hash-map")
        self.generic_visit(node)

    def visit_Assign(self, node):
        # seen = {} or seen = dict() → hash-map approach
        for target in node.targets:
            if isinstance(target, ast.Name):
                if isinstance(node.value, ast.Dict):
                    self.approaches.add("hash-map")
                if isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Name) and node.value.func.id == "dict":
                    self.approaches.add("hash-map")
        self.generic_visit(node)

    def visit_While(self, node):
        # while left < right → two-pointer approach
        test = node.test
        if isinstance(test, ast.Compare):
            left_op = test.left
            if isinstance(left_op, ast.Name) and left_op.id == "left":
                for comp in test.comparators:
                    if isinstance(comp, ast.Name) and comp.id == "right":
                        self.approaches.add("two-pointer")
        self.generic_visit(node)

    def visit_For(self, node):
        # nested loops → brute-force approach
        self._loop_depth += 1
        if self._loop_depth >= 2:
            self.approaches.add("brute-force")
        self.generic_visit(node)
        self._loop_depth -= 1

    def visit_FunctionDef(self, node):
        self._check_defaults(node.args)
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node):
        self._check_defaults(node.args)
        self.generic_visit(node)

    def _check_defaults(self, args):
        for default in list(args.defaults) + [d for d in args.kw_defaults if d]:
            if isinstance(default, (ast.List, ast.Dict, ast.Set)):
                self.findings.append(
                    "mutable default argument — use None as default and initialize inside"
                )

    def visit_AugAssign(self, node):
        if isinstance(node.op, ast.Add) and isinstance(node.target, ast.Name):
            self.findings.append(
                "string += in a loop is O(n^2) — collect parts and ''.join()"
            )
        self.generic_visit(node)

    def get_results(self):
        findings = sorted(set(self.findings))
        for approach in sorted(self.approaches):
            findings.append(f"Approach: {approach}")
        return findings


def check(source: str):
    try:
        tree = ast.parse(source)
    except SyntaxError as exc:
        return json.dumps([f"SyntaxError: {exc.msg} (line {exc.lineno})"])
    visitor = IdiomVisitor()
    visitor.visit(tree)
    return json.dumps(visitor.get_results())


check(__src)
`;
