namespace BeautyStudioApi.Common;

/// <summary>
/// Нормалізація українського номера до вигляду +380XXXXXXXXX (9 цифр після коду країни).
/// </summary>
public static class UaPhoneNormalizer
{
    private const string Prefix = "+380";
    private const int NationalLength = 9;

    public static bool TryNormalizeRequired(string? input, out string normalized, out string errorMessage)
    {
        normalized = string.Empty;
        errorMessage = string.Empty;

        if (string.IsNullOrWhiteSpace(input))
        {
            errorMessage = "Вкажіть телефон.";
            return false;
        }

        if (!TryExtractNationalDigits(input, out var national))
        {
            errorMessage = "Номер має містити цифри.";
            return false;
        }

        if (national.Length != NationalLength)
        {
            errorMessage = "Номер у форматі +380 та 9 цифр після коду країни.";
            return false;
        }

        normalized = Prefix + national;
        return true;
    }

    /// <summary>
    /// Порожнє або лише пробіли — null. Якщо є цифри, має бути повний номер (9 цифр після нормалізації).
    /// </summary>
    public static bool TryNormalizeOptional(string? input, out string? normalized, out string errorMessage)
    {
        normalized = null;
        errorMessage = string.Empty;

        if (string.IsNullOrWhiteSpace(input))
        {
            return true;
        }

        if (!TryExtractNationalDigits(input, out var national))
        {
            errorMessage = "Номер має містити цифри.";
            return false;
        }

        if (national.Length == 0)
        {
            normalized = null;
            return true;
        }

        if (national.Length != NationalLength)
        {
            errorMessage = "Номер у форматі +380 та 9 цифр після коду країни.";
            return false;
        }

        normalized = Prefix + national;
        return true;
    }

    private static bool TryExtractNationalDigits(string input, out string nationalDigits)
    {
        var d = string.Concat(input.Where(char.IsAsciiDigit));
        if (d.Length == 0)
        {
            nationalDigits = string.Empty;
            return false;
        }

        if (d.StartsWith("380", StringComparison.Ordinal))
        {
            d = d[3..];
        }
        else if (d[0] == '0')
        {
            d = d[1..];
        }

        if (d.Length > NationalLength)
        {
            d = d[..NationalLength];
        }

        nationalDigits = d;
        return true;
    }
}
