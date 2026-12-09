import { enUS, fiFI } from '@mui/material/locale';
import { alpha, createTheme } from '@mui/material/styles';

const palette = {
  primary: {
    main: '#283593',
    light: '#5f5fc4',
    dark: '#001064',
    contrastText: '#ffffff',
  },
  secondary: {
    main: '#f9a825',
    light: '#ffd95b',
    dark: '#c17900',
    contrastText: '#000000',
  },
  background: {
    default: '#f4f6f8',
    paper: '#ffffff',
  },
  text: {
    primary: '#1c2434',
    secondary: '#637381',
  },
};

const theme = createTheme({
  palette,
  typography: {
    fontFamily: "'Roboto', 'Helvetica', 'Arial', sans-serif",
    h1: {
      fontFamily: "'Merriweather', serif",
      fontWeight: 700,
    },
    h2: {
      fontFamily: "'Merriweather', serif",
      fontWeight: 700,
    },
    h3: {
      fontFamily: "'Merriweather', serif",
      fontWeight: 700,
    },
    h4: {
      fontFamily: "'Merriweather', serif",
      fontWeight: 700,
      color: palette.primary.main,
    },
    h5: {
      fontFamily: "'Merriweather', serif",
      fontWeight: 400,
    },
    h6: {
      fontFamily: "'Merriweather', serif",
      fontWeight: 400,
    },
    subtitle1: {
      color: palette.text.secondary,
    },
  },
  shape: {
    borderRadius: 8,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: palette.background.default,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
          boxShadow: '0px 4px 20px rgba(0, 0, 0, 0.05)',
        },
        elevation1: {
          boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.05)',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          borderRadius: 8,
          padding: '8px 24px',
          // MUI 9 removed the containedPrimary class; a variant matches the same buttons
          variants: [
            {
              props: { variant: 'contained', color: 'primary' },
              style: {
                boxShadow: '0 4px 6px rgba(40, 53, 147, 0.2)',
                '&:hover': {
                  boxShadow: '0 6px 10px rgba(40, 53, 147, 0.3)',
                },
              },
            },
          ],
        },
      },
    },
    MuiTextField: {
      styleOverrides: {
        root: {
          '& .MuiOutlinedInput-root': {
            backgroundColor: alpha(palette.background.paper, 0.8),
          },
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 700,
          backgroundColor: alpha(palette.primary.main, 0.05),
          color: palette.primary.main,
          borderBottom: `2px solid ${alpha(palette.primary.main, 0.1)}`,
        },
      },
    },
  },
});

/** The theme with MUI's own texts (table pagination, close buttons) in the given language. */
export const themeFor = (language: string) => createTheme(theme, language === 'en' ? enUS : fiFI);
