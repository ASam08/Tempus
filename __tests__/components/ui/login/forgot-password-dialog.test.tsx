import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ForgotPasswordDialog } from "@/components/ui/login/forgot-password-dialog";
import { authToastNotifications } from "@/components/general/auth-toast-notifications";
import { authClient } from "@/lib/auth-client";

jest.mock("@/components/general/auth-toast-notifications", () => ({
  authToastNotifications: jest.fn(),
}));

jest.mock("@/lib/auth-client", () => ({
  authClient: {
    requestPasswordReset: jest.fn(),
  },
}));

const mockAuthToast = authToastNotifications as unknown as jest.Mock;
const mockRequestPasswordReset =
  authClient.requestPasswordReset as unknown as jest.Mock;

const SUCCESS_TITLE = "Password reset requested!";
const ERROR_TITLE = "Password reset error!";
const SUCCESS_DESCRIPTION =
  "If an account with that email exists, we've sent you a link to reset your password.";
const ERROR_DESCRIPTION =
  "An error occurred while sending the password reset email. Please try again.";

async function openDialog() {
  const user = userEvent.setup();
  render(<ForgotPasswordDialog />);
  await user.click(screen.getByRole("button", { name: "Forgot password?" }));
  await screen.findByRole("dialog");
  return user;
}

function fillEmail(value: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value } });
}

async function waitForDialogToClose() {
  await waitFor(() => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
}

describe("ForgotPasswordDialog", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequestPasswordReset.mockResolvedValue({
      data: { status: true },
      error: null,
    });
    mockAuthToast.mockImplementation(async (action: () => Promise<unknown>) => {
      await action();
      return true;
    });
  });

  describe("trigger", () => {
    it("renders the trigger with the dialog closed", () => {
      render(<ForgotPasswordDialog />);

      expect(
        screen.getByRole("button", { name: "Forgot password?" }),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("opens the dialog with the form when the trigger is clicked", async () => {
      await openDialog();

      expect(
        screen.getByRole("heading", { name: "Forgot Password" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "If your account is registered with us, we will send a password reset link to your email.",
        ),
      ).toBeInTheDocument();

      const input = screen.getByLabelText("Email");
      expect(input).toHaveAttribute("type", "email");
      expect(input).toHaveAttribute("autocomplete", "email");
      expect(input).toHaveAttribute("placeholder", "m@example.com");
      expect(input).toHaveValue("");
      expect(input).toHaveAttribute("aria-invalid", "false");

      expect(
        screen.getByRole("button", { name: "Send Reset Link" }),
      ).toBeEnabled();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });
  });

  describe("validation", () => {
    it("shows an error and does not submit when the email is empty", async () => {
      const user = await openDialog();

      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(mockAuthToast).not.toHaveBeenCalled();
      expect(mockRequestPasswordReset).not.toHaveBeenCalled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
    });

    it("shows an error and does not submit when the email is invalid", async () => {
      const user = await openDialog();

      fillEmail("not-an-email");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveValue("not-an-email");
      expect(screen.getByLabelText("Email")).toHaveAttribute(
        "aria-invalid",
        "true",
      );
      expect(mockAuthToast).not.toHaveBeenCalled();
      expect(mockRequestPasswordReset).not.toHaveBeenCalled();
    });

    it("clears the error once a valid email is entered and submitted", async () => {
      const user = await openDialog();

      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));
      await screen.findByRole("alert");

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      await waitForDialogToClose();
      expect(mockAuthToast).toHaveBeenCalledTimes(1);
    });
  });

  describe("submission", () => {
    it("requests a password reset with the entered email and the reset redirect", async () => {
      const user = await openDialog();

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      await waitFor(() => {
        expect(mockAuthToast).toHaveBeenCalledTimes(1);
      });
      expect(mockAuthToast).toHaveBeenCalledWith(
        expect.any(Function),
        SUCCESS_TITLE,
        ERROR_TITLE,
        SUCCESS_DESCRIPTION,
        ERROR_DESCRIPTION,
      );
      expect(mockRequestPasswordReset).toHaveBeenCalledTimes(1);
      expect(mockRequestPasswordReset).toHaveBeenCalledWith({
        email: "user@example.com",
        redirectTo: "/reset-password",
      });
    });

    it("can be submitted by pressing enter in the email field", async () => {
      const user = await openDialog();

      await user.type(
        screen.getByLabelText("Email"),
        "user@example.com{Enter}",
      );

      await waitFor(() => {
        expect(mockRequestPasswordReset).toHaveBeenCalledWith({
          email: "user@example.com",
          redirectTo: "/reset-password",
        });
      });
    });

    it("closes the dialog when the request succeeds", async () => {
      const user = await openDialog();

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      await waitForDialogToClose();
    });

    it("keeps the dialog open with the entered email when the request fails", async () => {
      mockAuthToast.mockResolvedValue(false);
      const user = await openDialog();

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      await waitFor(() => {
        expect(mockAuthToast).toHaveBeenCalledTimes(1);
      });
      expect(
        await screen.findByRole("button", { name: "Send Reset Link" }),
      ).toBeEnabled();
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveValue("user@example.com");
    });

    it("disables the submit button and shows a sending label while the request is pending", async () => {
      let resolveToast!: (ok: boolean) => void;
      mockAuthToast.mockImplementation(
        () =>
          new Promise<boolean>((resolve) => {
            resolveToast = resolve;
          }),
      );
      const user = await openDialog();

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      const pendingButton = await screen.findByRole("button", {
        name: "Sending...",
      });
      expect(pendingButton).toBeDisabled();
      expect(
        screen.queryByRole("button", { name: "Send Reset Link" }),
      ).not.toBeInTheDocument();

      await act(async () => {
        resolveToast(true);
      });

      await waitForDialogToClose();
    });

    it("does not let the submit event bubble to a parent form", async () => {
      const parentSubmit = jest.fn((event: React.FormEvent) =>
        event.preventDefault(),
      );
      const user = userEvent.setup();
      render(
        <form onSubmit={parentSubmit}>
          <ForgotPasswordDialog />
        </form>,
      );
      await user.click(
        screen.getByRole("button", { name: "Forgot password?" }),
      );
      await screen.findByRole("dialog");

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));

      await waitFor(() => {
        expect(mockRequestPasswordReset).toHaveBeenCalledTimes(1);
      });
      expect(parentSubmit).not.toHaveBeenCalled();
    });
  });

  describe("closing", () => {
    it("closes the dialog when escape is pressed", async () => {
      const user = await openDialog();

      await user.keyboard("{Escape}");

      await waitForDialogToClose();
    });

    it("clears the entered email when the dialog is closed and reopened", async () => {
      const user = await openDialog();

      fillEmail("user@example.com");
      expect(screen.getByLabelText("Email")).toHaveValue("user@example.com");

      await user.keyboard("{Escape}");
      await waitForDialogToClose();

      await user.click(
        screen.getByRole("button", { name: "Forgot password?" }),
      );
      await screen.findByRole("dialog");

      expect(screen.getByLabelText("Email")).toHaveValue("");
      expect(mockAuthToast).not.toHaveBeenCalled();
    });

    it("clears validation errors when the dialog is closed and reopened", async () => {
      const user = await openDialog();

      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));
      await screen.findByRole("alert");

      await user.keyboard("{Escape}");
      await waitForDialogToClose();

      await user.click(
        screen.getByRole("button", { name: "Forgot password?" }),
      );
      await screen.findByRole("dialog");

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveAttribute(
        "aria-invalid",
        "false",
      );
    });

    it("clears the form after a successful submission so a reopen starts fresh", async () => {
      const user = await openDialog();

      fillEmail("user@example.com");
      await user.click(screen.getByRole("button", { name: "Send Reset Link" }));
      await waitForDialogToClose();

      await user.click(
        screen.getByRole("button", { name: "Forgot password?" }),
      );
      await screen.findByRole("dialog");

      expect(screen.getByLabelText("Email")).toHaveValue("");
    });
  });
});
